const app = document.querySelector('#app');
const DAY_NAMES = ['Saturday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const ROUTES = ['this-week', 'pay-summary', 'last-week', 'settings'];
let route = location.hash.slice(1) || 'this-week';
let settings, currentWeek, lastWeek, installPrompt;
const $ = (selector, scope = document) => scope.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function showToast(message) { const el = $('#toast'); el.textContent = message; el.classList.add('visible'); setTimeout(() => el.classList.remove('visible'), 2500); }
function dateLabel(date) { return new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`)); }
function periodLabel(start) { return `${dateLabel(start)} – ${dateLabel(Payroll.dayDate(start, 5))}`; }
function markNav() { document.querySelectorAll('[data-route]').forEach(button => button.classList.toggle('active', button.dataset.route === route)); }
function migrateWeek(week) {
  if (!week) return week;
  if (Array.isArray(week.days) && week.days.length === 7) { week.days = [week.days[0], ...week.days.slice(2, 7)]; week.updatedAt = new Date().toISOString(); }
  if (!Array.isArray(week.days)) week.days = Payroll.emptyWeek(week.startDate).days;
  while (week.days.length < 6) week.days.push(Payroll.emptyDay());
  week.days.forEach(day => { if (day.trainingHours == null) day.trainingHours = 0; });
  return week;
}
async function performRollover() {
  const start = Payroll.getWeekStart(); let current = await getWeek(start);
  const all = (await getAllWeeks()).sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (!current) {
    const prior = all.filter(week => week.startDate < start).pop();
    if (prior) { for (const old of all) if (old.startDate !== prior.startDate) await deleteWeek(old.startDate); lastWeek = migrateWeek(prior); await saveWeek(lastWeek); }
    current = Payroll.emptyWeek(start); await saveWeek(current); await saveMeta('activeWeek', start);
  } else { current = migrateWeek(current); await saveWeek(current); }
  currentWeek = current;
  const remaining = await getAllWeeks();
  lastWeek = remaining.filter(week => week.startDate < start).sort((a, b) => b.startDate.localeCompare(a.startDate))[0] || null;
  if (lastWeek) { lastWeek = migrateWeek(lastWeek); await saveWeek(lastWeek); }
}
async function boot() { settings = await getSettings(); await performRollover(); await render(); }
function header(title, subtitle = '') { return `<header class="screen-header"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div></header>`; }
function card(title, body) { return `<section class="card"><h3>${title}</h3>${body}</section>`; }
function dayCard(index, week) {
  const entry = week.days[index] || Payroll.emptyDay();
  const calc = Payroll.calculateDay(entry, settings, { saturday: index === 0 });
  const date = Payroll.dayDate(week.startDate, index);
  const fields = `<div class="entry-grid">
    <label class="field"><span>Start</span><input type="time" data-day="${index}" data-field="start" value="${esc(entry.start)}"></label>
    <label class="field"><span>Finish</span><input type="time" data-day="${index}" data-field="finish" value="${esc(entry.finish)}"></label>
    <label class="field"><span>Unpaid break (min)</span><input type="number" min="0" step="1" inputmode="numeric" placeholder="0" data-day="${index}" data-field="breakMinutes" value="${esc(entry.breakMinutes ?? 0)}"></label>
    <label class="field"><span>Jobs / bins</span><input type="number" min="0" step="1" inputmode="numeric" placeholder="0" data-day="${index}" data-field="jobs" value="${esc(entry.jobs ?? 0)}"></label>
    <label class="field"><span>Training allowance (hours)</span><input type="number" min="0" step="0.25" inputmode="decimal" placeholder="0" data-day="${index}" data-field="trainingHours" value="${esc(entry.trainingHours ?? 0)}"></label>
  </div>`;
  const meal = `<label class="field meal-field"><span>Meal allowance</span><select data-day="${index}" data-field="mealOverride"><option value="auto" ${entry.mealOverride === 'auto' ? 'selected' : ''}>Automatic (eligible at 10+ paid hours)</option><option value="yes" ${entry.mealOverride === 'yes' ? 'selected' : ''}>Apply manually</option><option value="no" ${entry.mealOverride === 'no' ? 'selected' : ''}>Do not apply</option></select></label>`;
  const result = calc.errors.length ? `<p class="validation" role="alert">${calc.errors.map(esc).join(' ')}</p>` : calc.hasShift && calc.complete ? `<div class="day-result"><div><span>Paid</span><b>${Payroll.formatHours(calc.paidHours)}</b></div><div><span>Normal</span><b>${Payroll.formatHours(calc.normalHours)}</b></div><div><span>1.5×</span><b>${Payroll.formatHours(calc.timeHalfHours)}</b></div><div><span>2×</span><b>${Payroll.formatHours(calc.doubleHours)}</b></div></div><p class="eligibility">${calc.mealEligible ? '✓ Meal allowance eligible' : 'Meal allowance not automatically eligible'}${calc.mealApplies ? ' · Applied' : ''}</p><div class="daily-pay"><span>Daily gross</span><b>${calc.grossTotal === null ? 'Set all hourly rates in Settings' : Payroll.formatMoney(calc.grossTotal)}</b></div>` : `<p class="hint">Enter start and finish times to calculate shift hours. Jobs and training can be recorded without shift times.</p>`;
  return `<article class="card day-card ${calc.hasShift && calc.complete ? 'completed' : ''}"><div class="day-heading day-title"><strong>${DAY_NAMES[index]}</strong><span>${dateLabel(date)}</span>${index === 0 ? '<small>Saturday rates</small>' : ''}</div>${fields}${meal}<div class="day-calculation">${result}</div></article>`;
}
async function renderThisWeek() {
  const summary = Payroll.summarizeWeek(currentWeek, settings);
  app.innerHTML = `${header('This Week', periodLabel(currentWeek.startDate))}<div class="summary-strip"><div><span>Paid hours</span><strong>${Payroll.formatHours(summary.hours.paid)}</strong></div><div><span>Jobs / bins</span><strong>${summary.jobs}</strong></div><div><span>Gross</span><strong>${summary.grossPay === null ? 'Incomplete' : Payroll.formatMoney(summary.grossPay)}</strong></div></div>${card('Weekly allowances', `<div class="form-grid"><label class="field"><span>Phone allowance paid this week</span><input type="number" min="0" step="0.01" inputmode="decimal" placeholder="Enter amount if paid" data-week-field="phoneAllowance" value="${esc(currentWeek.phoneAllowance ?? '')}"></label><label class="field"><span>Other allowance paid this week</span><input type="number" min="0" step="0.01" inputmode="decimal" placeholder="Enter amount if paid" data-week-field="otherAllowance" value="${esc(currentWeek.otherAllowance ?? '')}"></label></div><p class="hint">Allowances are included only when entered for this week.</p>`)}<div class="section-note">Work days: Saturday, then Monday to Friday</div>${DAY_NAMES.map((_, index) => dayCard(index, currentWeek)).join('')}<p class="privacy-note">Your entries are kept locally on this device.</p>`;
  app.querySelectorAll('[data-field]').forEach(input => {
    if (input.type === 'time') {
      // Do not replace the input while the native scrolling time picker is active.
      input.addEventListener('input', updateTimeEntry);
      input.addEventListener('change', updateTimeEntry);
      input.addEventListener('blur', () => renderThisWeek());
    } else input.addEventListener('change', updateEntry);
  });
  app.querySelectorAll('[data-week-field]').forEach(input => input.addEventListener('change', updateWeekAllowance));
}
async function updateEntry(event) {
  const element = event.currentTarget, index = Number(element.dataset.day), key = element.dataset.field;
  let value = element.value;
  if (['jobs', 'breakMinutes', 'trainingHours'].includes(key)) value = value === '' ? 0 : Number(value);
  currentWeek.days[index] ||= Payroll.emptyDay(); currentWeek.days[index][key] = value;
  currentWeek.updatedAt = new Date().toISOString(); await saveWeek(currentWeek); await renderThisWeek();
}
async function updateTimeEntry(event) {
  const element = event.currentTarget, index = Number(element.dataset.day), key = element.dataset.field;
  currentWeek.days[index] ||= Payroll.emptyDay(); currentWeek.days[index][key] = element.value;
  currentWeek.updatedAt = new Date().toISOString(); await saveWeek(currentWeek);
}
async function updateWeekAllowance(event) {
  const element = event.currentTarget, value = element.value === '' ? null : Number(element.value);
  currentWeek[element.dataset.weekField] = Number.isFinite(value) && value >= 0 ? value : null;
  currentWeek.updatedAt = new Date().toISOString(); await saveWeek(currentWeek); await renderThisWeek();
}
function moneyRow(label, amount) { return `<div class="money-row"><span>${label}</span><b>${Payroll.formatMoney(amount)}</b></div>`; }
function renderEarningsLines(summary) {
  const hourlyLines = summary.hourlyGross === null ? `<div class="money-row"><span>Hourly earnings</span><b>${summary.hours.paid > 0 ? 'Rates incomplete' : Payroll.formatMoney(0)}</b></div>` : `${moneyRow(`Normal (${Payroll.formatHours(summary.hours.normal)})`, summary.hours.normal * Number(settings.normalRate || 0))}${moneyRow(`Time-and-a-half (${Payroll.formatHours(summary.hours.timeHalf)})`, summary.hours.timeHalf * Number(settings.timeHalfRate || 0))}${moneyRow(`Double time (${Payroll.formatHours(summary.hours.double)})`, summary.hours.double * Number(settings.doubleRate || 0))}`;
  return `${hourlyLines}${moneyRow(`Training allowance (${Payroll.formatHours(summary.hours.training)})`, summary.trainingGross)}${moneyRow('Gross bin bonus', summary.grossBonus)}${moneyRow(`Meal allowance (${summary.mealCount} day${summary.mealCount === 1 ? '' : 's'})`, summary.mealGross)}${moneyRow('Phone allowance', summary.phoneAllowance)}${moneyRow('Other allowance', summary.otherAllowance)}`;
}
async function renderSummary(week, title) {
  if (!week) { app.innerHTML = `${header(title)}${card('No previous week', '<p class="hint">There is no saved previous week on this device yet.</p>')}`; return; }
  const summary = Payroll.summarizeWeek(week, settings), tax = TaxTable.summarizePay(summary, settings);
  const totalGross = summary.grossPay === null ? 'Incomplete — check shift entries and hourly rates' : Payroll.formatMoney(summary.grossPay);
  const warning = summary.incompleteDays ? `<div class="notice warning">${summary.incompleteDays} day${summary.incompleteDays === 1 ? ' has' : 's have'} incomplete or invalid information. Gross pay is unavailable.</div>` : '';
  const taxComplete = tax.complete && Number.isFinite(tax.binBonusWithholding);
  const netPay = taxComplete ? Payroll.formatMoney(tax.netPay) : 'Incomplete';
  const netBonus = taxComplete ? Payroll.formatMoney(Math.max(0, summary.grossBonus - tax.binBonusWithholding)) : 'Incomplete';
  const estimatedTax = tax.complete ? `${moneyRow('Estimated PAYG withholding (all taxable earnings)', tax.totalWithholding)}<div class="money-row"><span>HELP/VET/STSL withholding</span><b>Not calculated (disabled)</b></div>${moneyRow('Tax attributed to bin bonus', tax.binBonusWithholding)}${moneyRow('Bin bonus after attributed tax', Math.max(0, summary.grossBonus - tax.binBonusWithholding))}${moneyRow('Total estimated deductions', tax.totalWithholding)}<div class="money-row total"><span>Estimated net pay</span><b>${Payroll.formatMoney(tax.netPay)}</b></div>` : '<p class="hint">Net pay is unavailable until gross and tax data are complete.</p>';
  app.innerHTML = `${header(title, periodLabel(week.startDate))}${warning}<div class="summary-strip summary-highlight"><div><span>Estimated Net Pay</span><strong>${netPay}</strong></div><div><span>Estimated Bin Bonus after tax</span><strong>${netBonus}</strong></div></div>${card('Earnings', `${renderEarningsLines(summary)}<div class="money-row total"><span>Total gross pay</span><b>${totalGross}</b></div>`)}${card('Taxable earnings', `${moneyRow('Taxable hourly earnings', summary.taxableHourly ?? 0)}${moneyRow('Taxable training allowance', summary.taxableTraining)}${moneyRow('Taxable bin bonus', summary.taxableBonus)}${moneyRow('Taxable other allowances', summary.taxableAllowances)}${moneyRow('Taxable total (hours + training + bins + taxable allowances)', summary.taxableEarnings ?? 0)}`)}${card('Estimated PAYG and net pay', estimatedTax)}${card('Tax source', `<p class="hint"><strong>Third-party estimate only:</strong> ${esc(TaxTable.TABLE.source)}. Financial year ${esc(TaxTable.TABLE.financialYear)}, 1 July 2026 to 30 June 2027. HELP/VET/STSL is disabled until a verified Schedule 8 source is supplied.</p><p class="hint"><a href="${esc(TaxTable.TABLE.sourceUrl)}" target="_blank" rel="noopener">Official ATO weekly tax table page</a></p>`)}${card('Bin bonus', `${moneyRow(`${summary.jobs} jobs × ${Payroll.formatMoney(Number(settings.bonusRate) || 0)} per job`, summary.grossBonus)}<p class="hint">The bonus-after-tax estimate attributes the extra PAYG caused by the bonus (total PAYG on taxable earnings less PAYG without the bonus) to the bin bonus.</p>`)}${card('Hours', `${moneyRow('Paid hours worked', summary.hours.paid)}${moneyRow('Training allowance hours', summary.hours.training)}${moneyRow('Ordinary hours', summary.hours.normal)}${moneyRow('Time-and-a-half hours', summary.hours.timeHalf)}${moneyRow('Double-time hours', summary.hours.double)}`)}<p class="disclaimer">Gross earnings and PAYG estimates are not official payroll calculations. Check payslips and current ATO guidance before relying on them.</p>`;
}
function field(name, label, value, type = 'number', placeholder = '') { return `<label class="field"><span>${label}</span><input name="${name}" type="${type}" ${type === 'number' ? 'min="0" step="0.01" inputmode="decimal"' : ''} value="${esc(value ?? '')}" placeholder="${esc(placeholder)}"></label>`; }
function toggle(name, label, checked) { return `<label class="toggle"><span>${label}</span><select name="${name}"><option value="true" ${checked ? 'selected' : ''}>Yes</option><option value="false" ${!checked ? 'selected' : ''}>No</option></select></label>`; }
function taxToggle(name, label, taxable) { return `<label class="toggle"><span>${label}</span><select name="${name}"><option value="false" ${!taxable ? 'selected' : ''}>Non-taxable</option><option value="true" ${taxable ? 'selected' : ''}>Taxable</option></select></label>`; }
async function renderSettings() {
  app.innerHTML = `${header('Settings', 'Changes are saved on this device.')}<form id="settings-form">${card('Employee', `<div class="form-grid">${field('employeeName', 'Employee name', settings.employeeName, 'text', 'Enter name')}</div>`)}${card('Hourly rates', `<p class="hint">Enter the rates shown on your payslip. Saturday has no ordinary time.</p><div class="form-grid">${field('normalRate', 'Normal hourly rate', settings.normalRate)}${field('timeHalfRate', 'Time-and-a-half hourly rate', settings.timeHalfRate)}${field('doubleRate', 'Double-time hourly rate', settings.doubleRate)}</div>`)}${card('Bin bonus', `<div class="form-grid">${field('bonusRate', 'Bonus per job', settings.bonusRate)}</div>`)}${card('Training allowance', `<p class="hint">The allowance is calculated as the number of training hours entered for each day multiplied by this hourly value.</p><div class="form-grid">${field('trainingAllowanceRate', 'Training allowance per hour', settings.trainingAllowanceRate)}</div>`)}${card('Allowances', `<div class="form-grid">${field('mealAllowanceAmount', 'Meal allowance amount', settings.mealAllowanceAmount)}${taxToggle('mealAllowanceTaxable', 'Meal allowance taxable', settings.mealAllowanceTaxable)}${taxToggle('phoneAllowanceTaxable', 'Phone allowance taxable', settings.phoneAllowanceTaxable)}${taxToggle('otherAllowanceTaxable', 'Other allowance taxable', settings.otherAllowanceTaxable)}</div>`)}${card('Tax preferences', `${toggle('taxFreeThreshold', 'Tax-free threshold claimed', settings.taxFreeThreshold !== false)}<div class="toggle"><span>HELP/VET or study loan</span><b>Disabled</b></div><div class="notice warning">HELP/VET/STSL withholding is disabled in this stage. Tax estimates use third-party generated data and are not official ATO calculations.</div><div class="form-grid">${field('taxFinancialYear', 'Tax financial year', '2026–27', 'text')}${field('taxEffectiveDate', 'Tax effective date', '2026-07-01', 'date')}${field('taxTableVersion', 'Tax table version', 'weekly-tax-table-2026-27.csv', 'text')}</div>`)}<button class="primary-button" type="submit">Save settings</button><p class="hint">This app does not upload or synchronise your information.</p></form>`;
  $('#settings-form').addEventListener('submit', async event => {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const numberOrNull = value => value === '' ? null : (Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null);
    settings = { ...settings, employeeName: String(form.get('employeeName') || '').trim(), normalRate: numberOrNull(form.get('normalRate')),
      timeHalfRate: numberOrNull(form.get('timeHalfRate')), doubleRate: numberOrNull(form.get('doubleRate')),
      bonusRate: numberOrNull(form.get('bonusRate')) ?? 11.5, trainingAllowanceRate: numberOrNull(form.get('trainingAllowanceRate')),
      mealAllowanceAmount: numberOrNull(form.get('mealAllowanceAmount')), mealAllowanceTaxable: form.get('mealAllowanceTaxable') === 'true',
      phoneAllowanceTaxable: form.get('phoneAllowanceTaxable') === 'true', otherAllowanceTaxable: form.get('otherAllowanceTaxable') === 'true',
      taxFreeThreshold: form.get('taxFreeThreshold') === 'true', helpLoan: false, taxFinancialYear: '2026–27', taxEffectiveDate: '2026-07-01', taxTableVersion: 'weekly-tax-table-2026-27.csv' };
    await saveSettings(settings); showToast('Settings saved');
  });
}
async function render() {
  markNav();
  if (route === 'this-week') await renderThisWeek();
  else if (route === 'pay-summary') await renderSummary(currentWeek, 'Pay Summary');
  else if (route === 'last-week') await renderSummary(lastWeek, 'Last Week');
  else await renderSettings();
}
async function navigate(next) {
  if (!ROUTES.includes(next)) return;
  if (route === 'this-week' && next !== 'this-week' && window.flushPendingWeekSave && !(await window.flushPendingWeekSave())) return;
  route = next; history.replaceState(null, '', `#${route}`); await render();
}
document.querySelectorAll('[data-route]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.route)));
window.addEventListener('hashchange', async () => {
  const next = location.hash.slice(1);
  if (!ROUTES.includes(next)) return;
  if (route === 'this-week' && next !== 'this-week' && window.flushPendingWeekSave && !(await window.flushPendingWeekSave())) {
    history.replaceState(null, '', `#${route}`);
    return;
  }
  route = next; await render();
});
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; $('#install-button').hidden = false; });
$('#install-button').addEventListener('click', async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('#install-button').hidden = true; });
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => showToast('Offline installation is unavailable in this browser context.')));
boot().catch(error => { console.error(error); app.innerHTML = `${header('Unable to open app')}<section class="card"><p>Local storage could not be opened. Please use Safari or another modern browser and try again.</p></section>`; });
