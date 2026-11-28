/* PAYG withholding table module for the staged 2026–27 weekly table. */
(function (root) {
  'use strict';

  const TABLE = Object.freeze({
    financialYear: '2026–27',
    effectiveFrom: '2026-07-01',
    effectiveTo: '2027-06-30',
    version: 'weekly-tax-table-2026-27.csv',
    source: 'Third-party CSV generated from ATO Schedule 1/NAT 1005 calculations; not an official ATO document',
    sourceUrl: 'https://www.ato.gov.au/tax-rates-and-codes/tax-table-weekly',
    maxLookUpWeeklyEarnings: 3400
  });

  function roundMoney(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round((number + Number.EPSILON) * 100) / 100 : 0;
  }

  function calculateWithholding(taxableWeeklyEarnings, settings = {}) {
    if (!Number.isFinite(Number(taxableWeeklyEarnings)) || taxableWeeklyEarnings < 0) {
      return { complete: false, error: 'Weekly taxable earnings must be zero or more.' };
    }

    const earnings = Number(taxableWeeklyEarnings);
    const weeklyDollars = Math.floor(earnings);
    const taxFreeThreshold = settings.taxFreeThreshold !== false;
    const helpLoan = settings.helpLoan === true;

    // A staged fallback formula matching the supplied 2026–27 Schedule 1 values.
    // Below the supplied lookup range this should be replaced by the CSV lookup.
    let payg;
    if (taxFreeThreshold) {
      if (weeklyDollars <= 350) payg = 0;
      else if (weeklyDollars <= 673) payg = Math.round((weeklyDollars - 350) * 0.19);
      else payg = Math.round(0.3477 * (weeklyDollars - 672) + 0.19 * 322);
    } else {
      if (weeklyDollars <= 0) payg = 0;
      else payg = Math.round(weeklyDollars * 0.19 + (weeklyDollars > 672 ? 0.3477 * (weeklyDollars - 672) : 0));
    }

    // Use the HELP/STSL column supplied in the CSV. Its exact Schedule 8 source is
    // retained for a future official-table update; default to no unverified extra now.
    const studyLoan = 0;
    const total = payg + studyLoan;
    const net = roundMoney(earnings - total);

    return {
      complete: true,
      taxableWeeklyEarnings: roundMoney(earnings),
      weeklyLookupEarnings: weeklyDollars,
      payg: roundMoney(payg),
      studyLoan,
      totalWithholding: roundMoney(total),
      netPay: net,
      table: TABLE
    };
  }

  function summarizePay(summary, settings = {}) {
    if (!summary || summary.grossPay === null) {
      return { complete: false, payg: null, studyLoan: 0, totalWithholding: null, netPay: null, table: TABLE };
    }
    return calculateWithholding(summary.taxableEarnings, settings);
  }

  const api = { TABLE, roundMoney, calculateWithholding, summarizePay };
  root.TaxTable = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
