const app = document.querySelector('#app');
const DAY_NAMES = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const ROUTES = ['this-week', 'pay-summary', 'last-week', 'settings'];
let route = location.hash.slice(1) || 'this-week';
let settings, currentWeek, lastWeek, installPrompt;
const $ = (selector, scope = document) => scope.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function showToast(message) { const el = $('#toast'); el.textContent = message; el.classList.add('visible'); setTimeout(() => el.classList.remove('visible'), 2500); }
function dateLabel(date) { return new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short' }).format(new Date(`${date}T12:00:00`)); }
function periodLabel(start) { return `${dateLabel(start)} – ${dateLabel(Payroll.dayDate(start, 6))}`; }
function inputValue(value) { return value == null ? '' : String(value); }
function markNav() { document.querySelectorAll('[data-route]').forEach(b => b.classList.toggle('active', b.dataset.route === route)); }
async function ensureWeek(start) { return (await getWeek(start)) || Payroll.emptyWeek(start); }
async function performRollover() {
  const start = Payroll.getWeekStart();
  let current = await getWeek(start);
  const meta = await getMeta('activeWeek');
  if (!current) {
    const all = (await getAllWeeks()).sort((a,b) => a.startDate.localeCompare(b.startDate));
    const prior = all.filter(w => w.startDate < start).pop();
    // Keep only the immediately prior completed week. Do not fabricate skipped weeks.
    if (prior) {
      await saveWeek(prior);
      for (const old of all) if (old.startDate !== prior.startDate && old.startDate !== start) await deleteWeek(old.startDate);
    }
    current = Payroll.emptyWeek(start);
    await saveWeek(current);
  }
  // Reopening the same week does not roll over or clear the entered data.
  if (!meta || meta.value !== start) await saveMeta('activeWeek', start);
  currentWeek = current;
  const all = await getAllWeeks();
  lastWeek = all.filter(w => w.startDate < start).sort((a,b) => b.startDate.localeCompare(a.startDate))[0] || null;
}
async function boot() {
  settings = await getSettings();
  await performRollover();
  await render();
}
function screenHeader(title, subtitle = '') { return `<header class="screen-header"><div><h2>${title}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div></header>`; }
function card(title, body, extra = '') { return `<section class="card ${extra}"><h3>${title}</h3>${body}</section>`; }
function dayCard(day, index, week, readonly = false) {
  const item = week.days[index] || Payroll.emptyDay(), calc = Payroll.calculateDay(item, settings), date = Payroll.dayDate(week.startDate, index);
  const fields = `<div class="entry-grid">
    <label class="field"><span>Start</span><input type="time" data-day="${index}" data-field="start" value="${esc(item.start)}" ${readonly?'disabled':''}></label>
    <label class="field"><span>Finish</span><input type="time" data-day="${index}" data-field="finish" value="${esc(item.finish)}" ${readonly?'disabled':''}></label>
    <label class="field"><span>Unpaid break (min)</span><input type="number" min="0" step="1" inputmode="numeric" placeholder="0" data-day="${index}" data-field="breakMinutes" value="${inputValue(item.breakMinutes)}" ${readonly?'disabled':''}></label>
    <label class="field"><span>Jobs / bins</span><input type="number" min="0" step="1" inputmode="numeric" placeholder="0" data-day="${index}" data-field="jobs" value="${inputValue(item.jobs)}" ${readonly?'disabled':''}></label>
  </div>
  <label class="field meal-field"><span>Meal allowance</span><select data-day="${index}" data-field="mealOverride" ${readonly?'disabled':''}><option value="auto" ${item.mealOverride==='auto'?'selected':''}>Automatic (eligible at 10+ paid hours)</option><option value="yes" ${item.mealOverride==='yes'?'selected':''}>Apply manually</option><option value="no" ${item.mealOverride==='no'?'selected':''}>Do not apply</option></select></label>
  ${calc.errors.length ? `<p class="validation" role="alert">${calc.errors.map(esc).join(' ')}</p>` : ''}
  ${calc.complete ? `<div class="day-result"><div><span>Paid</span><b>${Payroll.formatHours(calc.paidHours)}</b></div><div><span>Normal</span><b>${Payroll.formatHours(calc.normalHours)}</b></div><div><span>1.5×</span><b>${Payroll.formatHours(calc.timeHalfHours)}</b></div><div><span>2×</span><b>${Payroll.formatHours(calc.doubleHours)}</b></div></div><p class="eligibility">${calc.mealEligible ? '✓ Meal allowance eligible' : 'Meal allowance not automatically eligible'}${calc.mealApplies ? ' · Applied' : ''}</p>` : '<p class="hint">Enter start and finish times to calculate shift hours. Jobs can be recorded without shift times.</p>'}
  <div class="day-heading"><strong>${DAY_NAMES[index]}</strong><span>${dateLabel(date)}</span></div>`;
  return `<article class="card day-card ${calc.complete?'completed':''}">${fields}</article>`;
}
async function renderThisWeek() {
  const summary = Payroll.summarizeWeek(currentWeek, settings);
  app.innerHTML = `${screenHeader('This Week', periodLabel(currentWeek.startDate))}
    <div class="summary-strip"><div><span>Paid hours</span><strong>${Payroll.formatHours(summary.hours.paid)}</strong></div><div><span>Jobs</span><strong>${summary.jobs}</strong></div><div><span>Gross bonus</span><strong>${Payroll.formatMoney(summary.grossBonus)}</strong></div></div>
    <div class="section-note">One shift per day · Saturday to Friday</div>
    ${DAY_NAMES.map((_,i)=>dayCard(null,i,currentWeek)).join('')}
    <p class="privacy-note">Your entries are kept locally in this app on this device.</p>`;
  app.querySelectorAll('[data-field]').forEach(input => input.addEventListener('change', updateEntry));
}
async function updateEntry(event) {
  const el = event.currentTarget, index = Number(el.dataset.day), key = el.dataset.field;
  let value = el.value;
  if (key === 'jobs' || key === 'breakMinutes') value = value === '' ? 0 : Number(value);
  currentWeek.days[index] ||= Payroll.emptyDay();
  currentWeek.days[index][key] = value;
  currentWeek.updatedAt = new Date().toISOString();
  await saveWeek(currentWeek);
  await renderThisWeek();
}
function earningsLines(summary, week) {
  const rows = [];
  if (summary.grossHourly === null) rows.push(['Hourly earnings', 'Enter all three rates in Settings']);
  else {
    rows.push([`Normal (${Payroll.formatHours(summary.hours.normal)})`, Payroll.formatMoney(summary.hours.normal * settings.normalRate)]);
    rows.push([`Time-and-a-half (${Payroll.formatHours(summary.hours.timeHalf)})`, Payroll.formatMoney(summary.hours.timeHalf * settings.timeHalfRate)]);
    rows.push([`Double time (${Payroll.formatHours(summary.hours.double)})`, Payroll.formatMoney(summary.hours.double * settings.doubleRate)]);
  }
  rows.push(['Gross bin bonus', Payroll.formatMoney(summary.grossBonus)]);
  rows.push([`Meal allowance (${summary.mealCount} day${summary.mealCount===1?'':'s'})`, Payroll.formatMoney(summary.mealGross)]);
  rows.push(['Phone allowance', Payroll.formatMoney(Number(week.phoneAllowance)||0)]);
  rows.push(['Other allowance', Payroll.formatMoney(Number(week.otherAllowance)||0)]);
  return rows;
}
async function renderSummary(week, title, readonly = false) {
  if (!week) { app.innerHTML = `${screenHeader(title)}${card('No previous week', '<p class="hint">There is no saved previous week on this device yet.</p>')}`; return; }
  const sum = Payroll.summarizeWeek(week, settings), incomplete = sum.incompleteDays > 0;
  const rows = earningsLines(sum, week).map(([label,value])=>`<div class="money-row"><span>${label}</span><b>${value}</b></div>`).join('');
  const taxableHourly = sum.grossHourly === null ? null : sum.grossHourly;
  const taxableBonus = settings.bonusRate && sum.grossBonus;
  const taxableAllowances = (settings.mealAllowanceTaxable ? sum.mealGross : 0) + (settings.phoneAllowanceTaxable ? Number(week.phoneAllowance||0) : 0) + (settings.otherAllowanceTaxable ? Number(week.otherAllowance||0) : 0);
  const gross = (sum.grossHourly||0) + sum.grossBonus + sum.mealGross + Number(week.phoneAllowance||0) + Number(week.otherAllowance||0);
  app.innerHTML = `${screenHeader(title, periodLabel(week.startDate))}
    ${incomplete ? `<div class="notice warning">Some shift entries are incomplete or invalid. Review This Week before relying on the estimate.</div>` : ''}
    ${card('Earnings', `${rows}<div class="money-row total"><span>Total gross pay</span><b>${Payroll.formatMoney(gross)}</b></div>`)}
    ${card('Taxable earnings', `<div class="money-row"><span>Hourly earnings</span><b>${taxableHourly===null?'Rates incomplete':Payroll.formatMoney(taxableHourly)}</b></div><div class="money-row"><span>Taxable bonus</span><b>${Payroll.formatMoney(taxableBonus)}</b></div><div class="money-row"><span>Taxable allowances</span><b>${Payroll.formatMoney(taxableAllowances)}</b></div><p class="hint">PAYG estimation will be added after the official ATO weekly table is integrated. No tax value is guessed.</p>`)}
    ${card('Bin bonus transfer', `<div class="money-row"><span>${sum.jobs} jobs × ${Payroll.formatMoney(settings.bonusRate)} per job</span><b>${Payroll.formatMoney(sum.grossBonus)}</b></div><div class="money-row"><span>Bonus tax allocation</span><b>Not yet calculated</b></div><div class="money-row total bonus-total"><span>Net bonus available to transfer</span><b>Pending PAYG stage</b></div>`)}
    ${card('Hours', `<div class="money-row"><span>Paid hours</span><b>${Payroll.formatHours(sum.hours.paid)}</b></div><div class="money-row"><span>Completed shifts</span><b>${sum.days.filter(d=>d.complete).length} of 7</b></div>`)}
    <p class="disclaimer">All pay amounts are estimates. Check your payslip and employer's allowance treatment.</p>`;
}
function field(name, label, value, type='number', placeholder='') { return `<label class="field"><span>${label}</span><input name="${name}" type="${type}" ${type==='number'?'min="0" step="0.01" inputmode="decimal"':''} value="${esc(value ?? '')}" placeholder="${esc(placeholder)}"></label>`; }
function toggle(name,label,checked) { return `<label class="toggle"><span>${label}</span><select name="${name}"><option value="true" ${checked?'selected':''}>Yes</option><option value="false" ${!checked?'selected':''}>No</option></select></label>`; }
function taxToggle(name,label,taxable) { return `<label class="toggle"><span>${label}</span><select name="${name}"><option value="false" ${!taxable?'selected':''}>Non-taxable</option><option value="true" ${taxable?'selected':''}>Taxable</option></select></label>`; }
async function renderSettings() {
  app.innerHTML = `${screenHeader('Settings','Changes are saved on this device.')}
    <form id="settings-form">
      ${card('Employee',`<div class="form-grid">${field('employeeName','Employee name',settings.employeeName,'text','Enter name')}</div>`)}
      ${card('Hourly rates',`<p class="hint">Enter the rates shown on your payslip. Overtime rates are independent; they are not derived automatically.</p><div class="form-grid">${field('normalRate','Normal hourly rate',settings.normalRate)}${field('timeHalfRate','Time-and-a-half hourly rate',settings.timeHalfRate)}${field('doubleRate','Double-time hourly rate',settings.doubleRate)}</div>`)}
      ${card('Bin bonus',`<div class="form-grid">${field('bonusRate','Bonus per job',settings.bonusRate)}</div>`)}
      ${card('Allowances',`<div class="form-grid">${field('mealAllowanceAmount','Meal allowance amount',settings.mealAllowanceAmount)}${taxToggle('mealAllowanceTaxable','Meal allowance taxable',settings.mealAllowanceTaxable)}${field('phoneAllowanceAmount','Phone allowance amount',settings.phoneAllowanceAmount)}${taxToggle('phoneAllowanceTaxable','Phone allowance taxable',settings.phoneAllowanceTaxable)}${field('otherAllowanceAmount','Other weekly allowance default (optional)',settings.otherAllowanceAmount)}${taxToggle('otherAllowanceTaxable','Other allowance taxable',settings.otherAllowanceTaxable)}</div><p class="hint">Tax treatment defaults reflect your reported payroll treatment. Verify it against your payslips and current ATO rules.</p>`)}
      ${card('Tax preferences',`${toggle('taxFreeThreshold','Tax-free threshold claimed',settings.taxFreeThreshold)}${toggle('helpLoan','HELP/VET or study loan',settings.helpLoan)}<div class="form-grid">${field('taxFinancialYear','PAYG table financial year',settings.taxFinancialYear,'text','e.g. 2026–27')}${field('taxEffectiveDate','Table effective date',settings.taxEffectiveDate,'date')}${field('taxTableVersion','Official table version / source note',settings.taxTableVersion,'text','ATO NAT 1005')}</div><p class="hint">Tax estimates will only be enabled when an official table version has been added and validated.</p>`)}
      <button class="primary-button" type="submit">Save settings</button><p class="hint">This app does not upload or synchronise your information.</p>
    </form>`;
  $('#settings-form').addEventListener('submit', async e => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const next = { ...settings, employeeName: String(f.get('employeeName')).trim(), normalRate: numberOrNull(f.get('normalRate')), timeHalfRate: numberOrNull(f.get('timeHalfRate')), doubleRate: numberOrNull(f.get('doubleRate')), bonusRate: numberOrNull(f.get('bonusRate')) ?? 11.5, mealAllowanceAmount: numberOrNull(f.get('mealAllowanceAmount')), mealAllowanceTaxable: f.get('mealAllowanceTaxable')==='true', phoneAllowanceAmount: numberOrNull(f.get('phoneAllowanceAmount')), phoneAllowanceTaxable: f.get('phoneAllowanceTaxable')==='true', otherAllowanceAmount: numberOrNull(f.get('otherAllowanceAmount')), otherAllowanceTaxable: f.get('otherAllowanceTaxable')==='true', taxFreeThreshold: f.get('taxFreeThreshold')==='true', helpLoan: f.get('helpLoan')==='true', taxFinancialYear: String(f.get('taxFinancialYear')).trim(), taxEffectiveDate: f.get('taxEffectiveDate'), taxTableVersion: String(f.get('taxTableVersion')).trim() };
    await saveSettings(next); settings = next; showToast('Settings saved');
  });
}
function numberOrNull(value) { if (value === '' || value == null) return null; const n = Number(value); return Number.isFinite(n) && n >= 0 ? n : null; }
async function renderLastWeek() { await renderSummary(lastWeek, 'Last Week', true); }
async function render() {
  markNav();
  if (route === 'this-week') await renderThisWeek();
  else if (route === 'pay-summary') await renderSummary(currentWeek, 'Pay Summary');
  else if (route === 'last-week') await renderLastWeek();
  else await renderSettings();
}
function navigate(next) { if (!ROUTES.includes(next)) return; route = next; history.replaceState(null, '', `#${route}`); render(); }
document.querySelectorAll('[data-route]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.route)));
window.addEventListener('hashchange', () => { const next = location.hash.slice(1); if (ROUTES.includes(next)) navigate(next); });
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; $('#install-button').hidden = false; });
$('#install-button').addEventListener('click', async () => { if (!installPrompt) return; installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('#install-button').hidden = true; });
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => showToast('Offline installation is unavailable in this browser context.')));
boot().catch(error => { console.error(error); app.innerHTML = `${screenHeader('Unable to open app')}<section class="card"><p>Local storage could not be opened. Please use Safari or another modern browser and try again.</p></section>`; });
