async function renderThisWeek() {
  const summary = Payroll.summarizeWeek(currentWeek, settings);
  const tax = TaxTable.summarizePay(summary, settings);
  const netPay = tax.complete ? Payroll.formatMoney(tax.estimatedNetPay) : 'Incomplete';
  const netBonus = tax.complete ? Payroll.formatMoney(tax.netBinBonus) : 'Incomplete';
  const netPayWithoutBonus = tax.complete
    ? Payroll.formatMoney(tax.estimatedNetPay - tax.netBinBonus)
    : 'Incomplete';
  const taxMessage = tax.complete ? '' : `<p class="notice warning" role="status" id="payroll-tax-message">${esc(tax.error || 'Check shift entries and pay settings to complete the estimate.')}</p>`;

  app.innerHTML = `${header('This Week', periodLabel(currentWeek.startDate))}
    <div class="section-note">Work days: Saturday, then Monday to Friday</div>
    ${DAY_NAMES.map((_, index) => dayCard(index, currentWeek)).join('')}
    ${card('Weekly allowances', `<div class="form-grid">
      <label class="field"><span>Phone allowance paid this week</span>
        <input type="number" min="0" step="0.01" inputmode="decimal" placeholder="Enter amount if paid" data-week-field="phoneAllowance" value="${esc(currentWeek.phoneAllowance ?? '')}">
      </label>
      <label class="field"><span>Other allowance paid this week</span>
        <input type="number" min="0" step="0.01" inputmode="decimal" placeholder="Enter amount if paid" data-week-field="otherAllowance" value="${esc(currentWeek.otherAllowance ?? '')}">
      </label>
    </div><p class="hint">Allowances are included only when entered for this week.</p>`)}
    ${card('Estimated pay', `${taxMessage}<div class="summary-strip summary-highlight">
      <div class="summary-primary"><span>Net Pay</span><strong id="this-week-net-pay">${netPay}</strong></div>
      <div class="summary-secondary summary-secondary-left"><span>Net Pay ex Bin Bonus</span><strong id="this-week-net-without-bonus">${netPayWithoutBonus}</strong></div>
      <div class="summary-secondary summary-secondary-right"><span>Net Bin Bonus</span><strong id="this-week-net-bonus">${netBonus}</strong></div>
    </div>
    <div class="summary-strip">
      <div><span>Paid hours</span><strong id="this-week-paid-hours">${Payroll.formatHours(summary.hours.paid)}</strong></div>
      <div><span>Jobs / bins</span><strong id="this-week-jobs">${summary.jobs}</strong></div>
      <div><span>Gross</span><strong id="this-week-gross">${summary.grossPay === null ? 'Incomplete' : Payroll.formatMoney(summary.grossPay)}</strong></div>
    </div>`)}
    <p class="privacy-note" id="timesheet-save-status" role="status">Edits save automatically to the shared timesheet.</p>`;

  app.querySelectorAll('[data-field]').forEach(input => {
    input.addEventListener('input', input.type === 'time' ? updateTimeEntry : updateEntry);
    if (input.type === 'time') {
      // iOS Reset can emit input without emitting change. Save both events so
      // clearing a time is persisted, while the control itself is never replaced.
      input.addEventListener('change', updateTimeEntry);
      input.addEventListener('blur', () => window.flushPendingWeekSave?.());
      // Do not replace a time input while iOS's native picker is open. Refresh
      // only that day's result once focus leaves its card.
      input.addEventListener('blur', event => {
        const cardElement = input.closest('.day-card');
        const nextCard = event.relatedTarget instanceof Element ? event.relatedTarget.closest('.day-card') : null;
        if (cardElement && nextCard !== cardElement) {
          const index = Number(input.dataset.day);
          const template = document.createElement('template');
          template.innerHTML = dayCard(index, currentWeek).trim();
          cardElement.replaceWith(template.content.firstElementChild);
        }
      });
    } else {
      input.addEventListener('change', updateEntry);
      input.addEventListener('blur', () => window.flushPendingWeekSave?.());
    }
  });
  app.querySelectorAll('[data-week-field]').forEach(input => {
    input.addEventListener('input', updateWeekAllowance);
    input.addEventListener('change', updateWeekAllowance);
    input.addEventListener('blur', () => window.flushPendingWeekSave?.());
  });
}

// Update aggregates without touching any entry controls. This is safe to call
// while a native iOS time picker is still active and emitting change events.
window.refreshThisWeekTotals = function (changedDayIndex) {
  if (!currentWeek || route !== 'this-week') return;
  const summary = Payroll.summarizeWeek(currentWeek, settings);
  const tax = TaxTable.summarizePay(summary, settings);
  const setText = (selector, value) => { const element = app.querySelector(selector); if (element) element.textContent = value; };
  setText('#this-week-net-pay', tax.complete ? Payroll.formatMoney(tax.estimatedNetPay) : 'Incomplete');
  setText('#this-week-net-without-bonus', tax.complete ? Payroll.formatMoney(tax.estimatedNetPay - tax.netBinBonus) : 'Incomplete');
  setText('#this-week-net-bonus', tax.complete ? Payroll.formatMoney(tax.netBinBonus) : 'Incomplete');
  setText('#this-week-paid-hours', Payroll.formatHours(summary.hours.paid));
  setText('#this-week-jobs', summary.jobs);
  setText('#this-week-gross', summary.grossPay === null ? 'Incomplete' : Payroll.formatMoney(summary.grossPay));
  const changedDayIndexes = Number.isInteger(changedDayIndex)
    ? [changedDayIndex]
    : [];
  changedDayIndexes.forEach(index => {
    const dayCardElement = app.querySelector(`.day-card [data-day="${index}"]`)?.closest('.day-card');
    const calculation = dayCardElement?.querySelector('.day-calculation');
    if (!dayCardElement || !calculation) return;
    const template = document.createElement('template');
    template.innerHTML = dayCard(index, currentWeek).trim();
    const updatedCard = template.content.firstElementChild;
    calculation.replaceWith(updatedCard.querySelector('.day-calculation'));
    dayCardElement.classList.toggle('completed', updatedCard.classList.contains('completed'));
  });
  let message = app.querySelector('#payroll-tax-message');
  if (!tax.complete && !message) {
    message = document.createElement('p');
    message.id = 'payroll-tax-message'; message.className = 'notice warning'; message.setAttribute('role', 'status');
    app.querySelector('#this-week-net-pay')?.closest('.card')?.querySelector('.summary-strip')?.before(message);
  }
  if (message) {
    if (tax.complete) message.remove();
    else message.textContent = tax.error || 'Check shift entries and pay settings to complete the estimate.';
  }
};
