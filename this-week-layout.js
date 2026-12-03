async function renderThisWeek() {
  const summary = Payroll.summarizeWeek(currentWeek, settings);
  const tax = TaxTable.summarizePay(summary, settings);
  const netPay = tax.complete ? Payroll.formatMoney(tax.estimatedNetPay) : 'Incomplete';
  const netBonus = tax.complete ? Payroll.formatMoney(tax.netBinBonus) : 'Incomplete';
  const taxMessage = tax.complete ? '' : `<p class="notice warning" role="status">${esc(tax.error || 'Check shift entries and pay settings to complete the estimate.')}</p>`;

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
      <div><span>Estimated Net Pay</span><strong>${netPay}</strong></div>
      <div><span>Estimated Bin Bonus after tax</span><strong>${netBonus}</strong></div>
    </div>
    <div class="summary-strip">
      <div><span>Paid hours</span><strong>${Payroll.formatHours(summary.hours.paid)}</strong></div>
      <div><span>Jobs / bins</span><strong>${summary.jobs}</strong></div>
      <div><span>Gross</span><strong>${summary.grossPay === null ? 'Incomplete' : Payroll.formatMoney(summary.grossPay)}</strong></div>
    </div>`)}
    <p class="privacy-note">Entries save automatically to the shared timesheet when each field is changed.</p>`;

  app.querySelectorAll('[data-field]').forEach(input => {
    if (input.type === 'time') input.addEventListener('change', updateTimeEntry);
    else input.addEventListener('change', updateEntry);
  });
  app.querySelectorAll('[data-week-field]').forEach(input => input.addEventListener('change', updateWeekAllowance));
}
