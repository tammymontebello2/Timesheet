/* PAYG withholding lookup backed by the 2026–27 weekly CSV. */
(function (root) {
  'use strict';

  const TABLE = Object.freeze({
    financialYear: '2026–27',
    effectiveFrom: '2026-07-01',
    effectiveTo: '2027-06-30',
    version: 'weekly-tax-table-2026-27.csv',
    source: 'ATO-aligned weekly withholding CSV supplied for this application',
    sourceUrl: 'https://www.ato.gov.au/tax-rates-and-codes/tax-table-weekly'
  });

  let rows = new Map();
  let maxLookUpWeeklyEarnings = 0;

  function roundMoney(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round((number + Number.EPSILON) * 100) / 100 : 0;
  }

  function parseCsvLine(line) {
    const fields = [];
    let value = '';
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const c = line[i];
      if (c === '"') {
        if (quoted && line[i + 1] === '"') { value += '"'; i += 1; }
        else quoted = !quoted;
      } else if (c === ',' && !quoted) {
        fields.push(value.trim()); value = '';
      } else value += c;
    }
    fields.push(value.trim());
    return fields;
  }

  function parseAmount(value) {
    const amount = Number(String(value).replace(/,/g, '').trim());
    return Number.isFinite(amount) && amount >= 0 ? amount : null;
  }

  function parseCsv(text) {
    const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/);
    if (!lines.length) throw new Error('The weekly tax CSV is empty.');
    const parsed = new Map();
    for (const line of lines.slice(1)) {
      if (!line.trim()) continue;
      const fields = parseCsvLine(line);
      if (fields.length < 3 || !fields[0] || fields.every(field => !field)) continue;
      const earnings = parseAmount(fields[0]);
      const withThreshold = parseAmount(fields[1]);
      const withoutThreshold = parseAmount(fields[2]);
      if (earnings === null || withThreshold === null || withoutThreshold === null || !Number.isInteger(earnings)) {
        throw new Error(`Invalid weekly tax CSV row: ${line}`);
      }
      parsed.set(earnings, { withThreshold, withoutThreshold });
    }
    if (!parsed.size) throw new Error('The weekly tax CSV contains no withholding rows.');
    rows = parsed;
    maxLookUpWeeklyEarnings = Math.max(...rows.keys());
    return parsed.size;
  }

  async function loadTable() {
    if (rows.size) return rows.size;
    if (typeof module !== 'undefined' && module.exports) {
      const fs = require('node:fs');
      const path = require('node:path');
      return parseCsv(fs.readFileSync(path.join(__dirname, TABLE.version), 'utf8'));
    }
    const response = await fetch(new URL(TABLE.version, document.baseURI), { cache: 'no-store' });
    if (!response.ok) throw new Error(`Unable to load weekly tax CSV (${response.status}).`);
    return parseCsv(await response.text());
  }

  function calculateWithholding(taxableWeeklyEarnings, settings = {}) {
    const earnings = Number(taxableWeeklyEarnings);
    if (!Number.isFinite(earnings) || earnings < 0) return { complete: false, error: 'Weekly taxable earnings must be zero or more.' };
    if (!rows.size) return { complete: false, error: 'The weekly tax table has not loaded.' };

    const weeklyDollars = Math.floor(earnings);
    if (weeklyDollars === 0) {
      return { complete: true, taxableWeeklyEarnings: roundMoney(earnings), weeklyLookupEarnings: 0,
        payg: 0, studyLoan: 0, totalWithholding: 0, netPay: roundMoney(earnings), table: TABLE };
    }
    const row = rows.get(weeklyDollars);
    if (!row) return { complete: false, error: `No withholding amount is available for weekly earnings of $${weeklyDollars.toLocaleString('en-AU')}.` };

    const payg = settings.taxFreeThreshold === false ? row.withoutThreshold : row.withThreshold;
    const total = roundMoney(payg);
    return { complete: true, taxableWeeklyEarnings: roundMoney(earnings), weeklyLookupEarnings: weeklyDollars,
      payg: roundMoney(payg), studyLoan: 0, totalWithholding: total, netPay: roundMoney(earnings - total), table: TABLE };
  }

  function summarizePay(summary, settings = {}) {
    if (!summary || summary.grossPay === null || summary.taxableEarnings === null) {
      return { complete: false, payg: null, hoursPayg: null, totalWithholding: null, netPay: null,
        binBonusWithholding: null, netBinBonus: null, nonTaxableAllowances: 0, table: TABLE };
    }

    const taxableTotal = roundMoney(Number(summary.taxableEarnings) || 0);
    const hoursAndTaxableAllowances = roundMoney(Number(summary.taxableBaseEarnings) || 0);

    // Hours worked includes normal, time-and-a-half, double-time and training allowance,
    // plus any taxable allowances. Bin bonuses are separate because the final split must
    // calculate the incremental tax attributable to them.
    const hoursOnlyTaxable = roundMoney(
      Math.max(0,
        (Number(summary.taxableHourly) || 0) +
        (Number(summary.taxableTraining) || 0) +
        (Number(summary.taxableAllowances) || 0)
      )
    );

    const hoursLookup = calculateWithholding(hoursOnlyTaxable, settings);
    const totalLookup = calculateWithholding(taxableTotal, settings);
    if (!hoursLookup.complete || !totalLookup.complete) {
      return { complete: false, payg: null, hoursPayg: null, totalWithholding: null, netPay: null,
        binBonusWithholding: null, netBinBonus: null,
        nonTaxableAllowances: roundMoney(summary.nonTaxableAllowances || 0), table: TABLE,
        error: hoursLookup.error || totalLookup.error };
    }

    const hoursPayg = hoursLookup.totalWithholding;
    const totalWithholding = totalLookup.totalWithholding;
    const binBonusWithholding = roundMoney(Math.max(0, totalWithholding - hoursPayg));
    const grossBinBonus = roundMoney(Number(summary.grossBonus) || 0);
    const netBinBonus = roundMoney(Math.max(0, grossBinBonus - binBonusWithholding));

    // Meal and phone allowances are separately shown. Only non-taxable amounts are added here.
    const nonTaxableAllowances = roundMoney(
      (Number(summary.mealGross) || 0) * (settings.mealAllowanceTaxable ? 0 : 1) +
      (Number(summary.phoneAllowance) || 0) * (settings.phoneAllowanceTaxable ? 0 : 1)
    );

    const estimatedNetPay = roundMoney(taxableTotal - totalWithholding + nonTaxableAllowances);

    return {
      complete: true,
      taxableTotal,
      hoursOnlyTaxable,
      hoursPayg,
      payg: totalWithholding,
      totalWithholding,
      binBonusWithholding,
      netBinBonus,
      nonTaxableAllowances,
      estimatedNetPay,
      netPay: estimatedNetPay,
      studyLoan: 0,
      table: TABLE
    };
  }

  const api = { TABLE, roundMoney, parseCsv, loadTable, calculateWithholding, summarizePay };
  root.TaxTable = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    loadTable();
  }
})(typeof window !== 'undefined' ? window : globalThis);
