const app = document.querySelector('#app');
const DAY_NAMES = ['Saturday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const ROUTES = ['this-week', 'pay-summary', 'last-week', 'settings'];
let route = location.hash.slice(1) || 'this-week';
let settings, currentWeek, lastWeek, installPrompt;
const $ = (selector, scope = document) => scope.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function showToast(message) {
  const el = $('#toast'); el.textContent = message; el.classList.add('visible');
  setTimeout(() => el.classList.remove('visible'), 2500);
}
function dateLabel(date) { return new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`)); }
function periodLabel(start) { return `${dateLabel(start)} – ${dateLabel(Payroll.dayDate(start, 5))}`; }
function markNav() { document.querySelectorAll('[data-route]').forEach(button => button.classList.toggle('active', button.dataset.route === route)); }
function migrateWeek(week) {
  if (!week) return week;
  // Earlier versions stored Sunday at index 1 and weekdays Monday–Friday at indexes 2–6.
  if (Array.isArray(week.days) && week.days.length === 7) {
    week.days = [week.days[0], ...week.days.slice(2, 7)];
    week.updatedAt = new Date().toISOString();
  }
  if (!Array.isArray(week.days)) week.days = Payroll.emptyWeek(week.startDate).days;
  while (week.days.length < 6) week.days.push(Payroll.emptyDay());
  return week;
}
async function performRollover() {
  const start = Payroll.getWeekStart();
  let current = await getWeek(start);
  const all = (await getAllWeeks()).sort((a, b) => a.startDate.localeCompare(b.startDate));
  if (!current) {
    const prior = all.filter(week => week.startDate < start).pop();
    if (prior) {
      for (const old of all) if (old.startDate !== prior.startDate) await deleteWeek(old.startDate);
      lastWeek = migrateWeek(prior);
      await saveWeek(lastWeek);
    }
    current = Payroll.emptyWeek(start);
    await saveWeek(current);
    await saveMeta('activeWeek', start);
  } else {
    current = migrateWeek(current);
    await saveWeek(current);
  }
  currentWeek = current;
  const remainingWeeks = await getAllWeeks();
  lastWeek = remainingWeeks.filter(week => week.startDate < start).sort((a, b) => b.startDate.localeCompare(a.startDate))[0] || null;
  if (lastWeek) { lastWeek = migrateWeek(lastWeek); await saveWeek(lastWeek); }
}
async function boot() {
  settings = await getSettings();
  await performRollover();
  await render();
}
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
  </div>
  <label class="field meal-field"><span>Meal allowance</span><select data-day="${index}" data-field="mealOverride">
    <option value="auto" ${entry.mealOverride === 'auto' ? 'selected' : ''}>Automatic (eligible at 10+ paid hours)</option>
    <option value="yes" ${entry.mealOverride === 'yes' ? 'selected' : ''}>Apply manually</option>
    <option value="no" ${entry.mealOverride === 'no' ? 'selected' : ''}>Do not apply</option>
  </select></label>
  ${calc.errors.length ? `<p class="validation" role="alert">${calc.errors.map(esc).join(' ')}</p>` : ''}
  ${calc.hasShift && calc.complete ? `<div class="day-result"><div><span>Paid</span><b>${Payroll.formatHours(calc.paidHours)}</b></div><div><span>${index === 0 ? 'Normal' : 'Normal'}</span><b>${Payroll.formatHours(calc.normalHours)}</b></div><div><span>1.5×</span><b>${Payroll.formatHours(calc.timeHalfHours)}</b></div><div><span>2×</span><b>${Payroll.formatHours(calc.doubleHours)}</b></div></div>
    <p class="eligibility">${calc.mealEligible ? '✓ Meal allowance eligible' : 'Meal allowance not automatically eligible'}${calc.mealApplies ? ' · Applied' : ''}</p>
    <div class="daily-pay"><span>Daily gross</span><b>${calc.grossTotal === null ? (calc.paidHours > 0 ? 'Set all hourly rates in Settings' : Payroll.formatMoney(calc.grossBonus + calc.mealGross)) : Payroll.formatMoney(calc.grossTotal)}</b></div>`
    : '<p class="hint">Enter start and finish times to calculate shift hours. Jobs can be recorded without shift times.</p>'}
  <div class="day-heading"><strong>${DAY_NAMES[index]}</strong><span>${dateLabel(date)}</span>${index === 0 ? '<small>Saturday rates</small>' : ''}</div>`;
  return `<article class="card day-card ${calc.hasShift && calc.complete ? 'completed' : ''}"><div class="day-heading day-title"><strong>${DAY_NAMES[index]}</strong><span>${dateLabel(date)}</span>${index === 0 ? '<small>1.5× first 2 hours · 2× after</small>' : ''}</div>${fields}</article>`;
}
async function renderThisWeek() {
  const summary = Payroll.summarizeWeek(currentWeek, settings);
  app.innerHTML = `${header('This Week', periodLabel(currentWeek.startDate))}
    <div class="summary-strip"><div><span>Paid hours</span><strong>${Payroll.formatHours(summary.hours.paid)}</strong></div><div><span>Jobs</span><strong>${summary.jobs}</strong></div><div><span>Gross bonus</span><strong>${Payroll.formatMoney(summary.grossBonus)}</strong></div></div>
    ${card('Weekly allowances', `<div class="form-grid">
      <label class="field"><span>Phone allowance paid this week</span><input type="number" min="0" step="0.01" inputmode="decimal" placeholder="${settings.phoneAllowanceAmount == null ? 'Enter amount if paid' : `Usual amount ${settings.phoneAllowanceAmount}; enter if paid`}" data-week-field="phoneAllowance" value="${currentWeek.phoneAllowance ?? ''}"></label>
      <label class="field"><span>Other allowance paid this week</span><input type="number" min="0" step="0.01" inputmode="decimal" placeholder="Enter amount if paid" data-week-field="otherAllowance" value="${currentWeek.otherAllowance ?? ''}"></label>
    </div><p class="hint">Allowances are included only when entered for this week. They are never carried forward automatically.</p>`)}
    <div class="section-note">Work days: Saturday, then Monday to Friday</div>
    ${DAY_NAMES.map((_, index) => dayCard(index, currentWeek)).join('')}
    <p class="privacy-note">Your entries are kept locally in this app on this device.</p>`;
  app.querySelectorAll('[data-field]').forEach(input => input.addEventListener('change', updateEntry));
  app.querySelectorAll('[data-week-field]').forEach(input => input.addEventListener('change', updateWeekAllowance));
}
async function updateEntry(event) {
  const element = event.currentTarget, index = Number(element.dataset.day), key = element.dataset.field;
  let value = element.value;
  if (key === 'jobs' || key === 'breakMinutes') value = value === '' ? 0 : Number(value);
  currentWeek.days[index] ||= Payroll.emptyDay();
  currentWeek.days[index][key] = value;
  currentWeek.updatedAt = new Date().toISOString();
  await saveWeek(currentWeek);
  await renderThisWeek();
}
async function updateWeekAllowance(event) {
  const element = event.currentTarget;
  const value = element.value === '' ? null : Number(element.value);
  currentWeek[element.dataset.weekField] = Number.isFinite(value) && value >= 0 ? value : null;
  currentWeek.updatedAt = new Date().toISOString();
  await saveWeek(currentWeek);
  await renderThisWeek();
}
function moneyRow(label, amount) { return `<div class="money-row"><span>${label}</span><b>${Payroll.formatMoney(amount)}</b></div>`; }
function renderEarningsLines(summary) {
  const hourlyLines = summary.hourlyGross === null
    ? `<div class="money-row"><span>Hourly earnings</span><b>${summary.hours.paid > 0 ? 'Rates incomplete' : Payroll.formatMoney(0)}</b></div>`
    : `${moneyRow(`Normal (${Payroll.formatHours(summary.hours.normal)})`, summary.hours.normal * Number(settings.normalRate || 0))}
       ${moneyRow(`Time-and-a-half (${Payroll.formatHours(summary.hours.timeHalf)})`, summary.hours.timeHalf * Number(settings.timeHalfRate || 0))}
       ${moneyRow(`Double time (${Payroll.formatHours(summary.hours.double)})`, summary.hours.double * Number(settings.doubleRate || 0))}`;
  return `${hourlyLines}${moneyRow('Gross bin bonus', summary.grossBonus)}${moneyRow(`Meal allowance (${summary.mealCount} day${summary.mealCount === 1 ? '' : 's'})`, summary.mealGross)}${moneyRow('Phone allowance', summary.phoneAllowance)}${moneyRow('Other allowance', summary.otherAllowance)}`;
}
async function renderSummary(week, title) {
  if (!week) { app.innerHTML = `${header(title)}${card('No previous week', '<p class="hint">There is no saved previous week on this device yet.</p>')}`; return; }
  const summary = Payroll.summarizeWeek(week, settings);
  const totalGross = summary.grossPay === null ? 'Incomplete — check shift entries and hourly rates' : Payroll.formatMoney(summary.grossPay);
  const warning = summary.incompleteDays ? `<div class="notice warning">${summary.incompleteDays} day${summary.incompleteDays === 1 ? ' has' : 's have'} incomplete or invalid information. Gross pay is withheld until corrected.</div>` : '';
  app.innerHTML = `${header(title, periodLabel(week.startDate))}${warning}
    ${card('Earnings', `${renderEarningsLines(summary)}<div class="money-row total"><span>Total gross pay</span><b>${totalGross}</b></div>`)}
    ${card('Taxable earnings', `${moneyRow('Taxable hourly earnings', summary.taxableHourly ?? 0)}${moneyRow('Taxable bin bonus', summary.taxableBonus)}${moneyRow('Taxable allowances', summary.taxableAllowances)}<div class="money-row total"><span>Total taxable earnings</span><b>${summary.taxableEarnings === null ? 'Incomplete — check rates and shifts' : Payroll.formatMoney(summary.taxableEarnings)}</b></div><p class="hint">PAYG will be estimated using the official ATO weekly table in the tax stage. No tax value is guessed.</p>`)}
    ${card('Bin bonus', `${moneyRow(`${summary.jobs} jobs × ${Payroll.formatMoney(Number(settings.bonusRate) || 0)} per job`, summary.grossBonus)}<div class="money-row"><span>Additional tax allocated to bonus</span><b>Pending official PAYG calculation</b></div><div class="money-row total bonus-total"><span>Net bonus available to transfer</span><b>Pending PAYG stage</b></div>`)}
    ${card('Hours', `${moneyRow('Paid hours', summary.hours.paid)}<div class="money-row"><span>Ordinary hours</span><b>${Payroll.formatHours(summary.hours.normal)}</b></div><div class="money-row"><span>Time-and-a-half hours</span><b>${Payroll.formatHours(summary.hours.timeHalf)}</b></div><div class="money-row"><span>Double-time hours</span><b>${Payroll.formatHours(summary.hours.double)}</b></div><div class="money-row"><span>Completed shifts</span><b>${summary.completedShifts} of 6</b></div>`)}
    <p class="disclaimer">Gross earnings are estimates. PAYG and net pay are not yet calculated. Check payslips and your employer’s allowance treatment.</p>`;
}
function field(name, label, value, type = 'number', placeholder = '') {
  return `<label class="field"><span>${label}</span><input name="${name}" type="${type}" ${type === 'number' ? 'min="0" step="0.01" inputmode="decimal"' : ''} value="${esc(value ?? '')}" placeholder="${esc(placeholder)}"></label>`;
}
function toggle(name, label, checked) {
  return `<label class="toggle"><span>${label}</span><select name="${name}"><option value="true" ${checked ? 'selected' : ''}>Yes</option><option value="false" ${!checked ? 'selected' : ''}>No</option></select></label>`;
}
function taxToggle(name, label, taxable) {
  return `<label class="toggle"><span>${label}</span><select name="${name}"><option value="false" ${!taxable ? 'selected' : ''}>Non-taxable</option><option value="true" ${taxable ? 'selected' : ''}>Taxable</option></select></label>`;
}
async function renderSettings() {
  app.innerHTML = `${header('Settings', 'Changes are saved on this device.')}
    <form id="settings-form">
      ${card('Employee', `<div class="form-grid">${field('employeeName', 'Employee name', settings.employeeName, 'text', 'Enter name')}</div>`)}
      ${card('Hourly rates', `<p class="hint">Enter the rates shown on your payslip. Saturday has no ordinary time: the first 2 paid hours use the time-and-a-half rate and the rest use the double-time rate. Weekday rates use ordinary time for the first 8 paid hours, then 1.5× for 2 hours, then 2×.</p><div class="form-grid">${field('normalRate', 'Weekday normal hourly rate', settings.normalRate)}${field('timeHalfRate', 'Time-and-a-half hourly rate', settings.timeHalfRate)}${field('doubleRate', 'Double-time hourly rate', settings.doubleRate)}</div>`)}
      ${card('Bin bonus', `<div class="form-grid">${field('bonusRate', 'Bonus per job', settings.bonusRate)}</div>`)}
      ${card('Allowances', `<div class="form-grid">${field('mealAllowanceAmount', 'Meal allowance amount', settings.mealAllowanceAmount)}${taxToggle('mealAllowanceTaxable', 'Meal allowance taxable', settings.mealAllowanceTaxable)}${field('phoneAllowanceAmount', 'Usual phone allowance amount (reference only)', settings.phoneAllowanceAmount)}${taxToggle('phoneAllowanceTaxable', 'Phone allowance taxable', settings.phoneAllowanceTaxable)}${taxToggle('otherAllowanceTaxable', 'Other allowance taxable', settings.otherAllowanceTaxable)}</div><p class="hint">Tax treatment defaults reflect your reported payroll treatment. Verify them against payslips and current ATO rules. Phone amounts are entered in This Week only when paid.</p>`)}
      ${card('Tax preferences', `${toggle('taxFreeThreshold', 'Tax-free threshold claimed', settings.taxFreeThreshold)}${toggle('helpLoan', 'HELP/VET or study loan', settings.helpLoan)}<div class="form-grid">${field('taxFinancialYear', 'PAYG table financial year', settings.taxFinancialYear, 'text', 'e.g. 2026–27')}${field('taxEffectiveDate', 'Table effective date', settings.taxEffectiveDate, 'date')}${field('taxTableVersion', 'Official table version / source note', settings.taxTableVersion, 'text', 'ATO NAT 1005')}</div><p class="hint">Tax estimates will only be enabled when an official table version has been added and validated.</p>`)}
      <button class="primary-button" type="submit">Save settings</button><p class="hint">This app does not upload or synchronise your information.</p>
    </form>`;
  $('#settings-form').addEventListener('submit', async event => {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const numberOrNull = value => value === '' ? null : (Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null);
    settings = {
      ...settings, employeeName: String(form.get('employeeName')).trim(),
      normalRate: numberOrNull(form.get('normalRate')), timeHalfRate: numberOrNull(form.get('timeHalfRate')),
      doubleRate: numberOrNull(form.get('doubleRate')), bonusRate: numberOrNull(form.get('bonusRate')) ?? 11.5,
      mealAllowanceAmount: numberOrNull(form.get('mealAllowanceAmount')), mealAllowanceTaxable: form.get('mealAllowanceTaxable') === 'true',
      phoneAllowanceAmount: numberOrNull(form.get('phoneAllowanceAmount')), phoneAllowanceTaxable: form.get('phoneAllowanceTaxable') === 'true',
      otherAllowanceTaxable: form.get('otherAllowanceTaxable') === 'true', taxFreeThreshold: form.get('taxFreeThreshold') === 'true',
      helpLoan: form.get('helpLoan') === 'true', taxFinancialYear: String(form.get('taxFinancialYear')).trim(),
      taxEffectiveDate: form.get('taxEffectiveDate'), taxTableVersion: String(form.get('taxTableVersion')).trim()
    };
    await saveSettings(settings); showToast('Settings saved');
  });
}
async function renderLastWeek() { await renderSummary(lastWeek, 'Last Week'); }
async function render() {
  markNav();
  if (route === 'this-week') await renderThisWeek();
  else if (route === 'pay-summary') await renderSummary(currentWeek, 'Pay Summary');
  else if (route === 'last-week') await renderLastWeek();
  else await renderSettings();
}
function navigate(next) {
  if (!ROUTES.includes(next)) return;
  route = next; history.replaceState(null, '', `#${route}`); render();
}
document.querySelectorAll('[data-route]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.route)));
window.addEventListener('hashchange', () => { const next = location.hash.slice(1); if (ROUTES.includes(next)) navigate(next); });
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; $('#install-button').hidden = false; });
$('#install-button').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('#install-button').hidden = true;
});
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => showToast('Offline installation is unavailable in this browser context.')));
boot().catch(error => {
  console.error(error);
  app.innerHTML = `${header('Unable to open app')}<section class="card"><p>Local storage could not be opened. Please use Safari or another modern browser and try again.</p></section>`;
});
