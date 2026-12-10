// Overrides the legacy summary renderer with the requested tax attribution breakdown.
// This file is loaded after app.js so the main and last-week routes use this implementation.
window.renderSummary = async function renderSummary(week, title) {
  if (!week) {
    app.innerHTML = `${header(title)}${card('No previous week', '<p class="hint">There is no saved previous week on this device yet.</p>')}`;
    return;
  }

  const summary = Payroll.summarizeWeek(week, settings);
  const tax = TaxTable.summarizePay(summary, settings);
  const netPay = tax.complete ? Payroll.formatMoney(tax.estimatedNetPay) : 'Incomplete';
  const netBinBonus = tax.complete ? Payroll.formatMoney(tax.netBinBonus) : 'Incomplete';
  const netPayWithoutBonus = tax.complete
    ? Payroll.formatMoney(tax.estimatedNetPay - tax.netBinBonus)
    : 'Incomplete';
  const totalGross = summary.grossPay === null
    ? 'Incomplete — check shift entries and hourly rates'
    : Payroll.formatMoney(summary.grossPay);
  const warning = summary.incompleteDays
    ? `<div class="notice warning">${summary.incompleteDays} day${summary.incompleteDays === 1 ? ' has' : 's have'} incomplete or invalid information. Gross pay is unavailable.</div>`
    : '';

  const estimatedTax = tax.complete
    ? `${moneyRow('Estimated PAYG withholding (hours worked)', tax.hoursPayg)}
       ${moneyRow('Tax attributed to bin bonus', tax.binBonusWithholding)}
       ${moneyRow('Bin bonus after attributed tax', tax.netBinBonus)}
       ${moneyRow('Phone and meal allowances (non-taxable)', tax.nonTaxableAllowances)}
       <div class="money-row total"><span>Estimated net pay</span><b>${Payroll.formatMoney(tax.estimatedNetPay)}</b></div>`
    : `<p class="hint">${esc(tax.error || 'Net pay is unavailable until gross and tax data are complete.')}</p>`;

  // Deliberately format hours as plain quantities, never via the currency formatter.
  const hoursRow = (label, hours) => {
    const value = Number(hours);
    const displayedHours = Number.isFinite(value) ? `${Number(value.toFixed(2))} h` : '—';
    return `<div class="money-row hours-row"><span>${label}</span><b>${displayedHours}</b></div>`;
  };

  app.innerHTML = `${header(title, periodLabel(week.startDate))}${warning}
    <div class="summary-strip summary-highlight">
      <div class="summary-primary"><span>Net Pay</span><strong>${netPay}</strong></div>
      <div class="summary-secondary summary-secondary-left"><span>Net Pay ex Bin Bonus</span><strong>${netPayWithoutBonus}</strong></div>
      <div class="summary-secondary summary-secondary-right"><span>Net Bin Bonus</span><strong>${netBinBonus}</strong></div>
    </div>
    ${card('Earnings', `${renderEarningsLines(summary)}<div class="money-row total"><span>Total gross pay</span><b>${totalGross}</b></div>`)}
    ${card('Taxable earnings', `${moneyRow('Taxable hourly earnings', summary.taxableHourly ?? 0)}
      ${moneyRow('Taxable training allowance', summary.taxableTraining)}
      ${moneyRow('Taxable bin bonus', summary.taxableBonus)}
      ${moneyRow('Taxable allowances', summary.taxableAllowances)}
      ${moneyRow('Taxable total (hours + training + bins + taxable allowances)', summary.taxableEarnings ?? 0)}`)}
    ${card('Estimated PAYG and net pay', estimatedTax)}
    ${card('Tax source', `<p class="hint"><strong>CSV withholding estimate:</strong> ${esc(TaxTable.TABLE.source)}. Financial year ${esc(TaxTable.TABLE.financialYear)}, 1 July 2026 to 30 June 2027.</p>
      <p class="hint"><a href="${esc(TaxTable.TABLE.sourceUrl)}" target="_blank" rel="noopener">Official ATO weekly tax table page</a></p>`)}
    ${card('Bin bonus', `${moneyRow(`${summary.jobs} jobs × ${Payroll.formatMoney(Number(settings.bonusRate) || 0)} per job`, summary.grossBonus)}
      ${moneyRow('Tax attributed to bin bonus', tax.complete ? tax.binBonusWithholding : 0)}
      ${moneyRow('Bin bonus after attributed tax', tax.complete ? tax.netBinBonus : 0)}`)}
    ${card('Hours', `${hoursRow('Paid hours', summary.hours.paid)}
      ${hoursRow('Ordinary hours', summary.hours.normal)}
      ${hoursRow('Time-and-a-half hours', summary.hours.timeHalf)}
      ${hoursRow('Double-time hours', summary.hours.double)}
      ${hoursRow('Training allowance hours', summary.hours.training)}`)}
    <p class="disclaimer">Gross earnings and PAYG estimates are not official payroll calculations. Check payslips and current ATO guidance before relying on them.</p>`;
};
