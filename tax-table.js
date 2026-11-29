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
  let loadPromise = null;
  let maxLookUpWeeklyEarnings = 0;

  function roundMoney(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round((number + Number.EPSILON) * 100) / 100 : 0;
  }

  function parseCsvLine(line) {
    const fields = [];
    let value = '';
    let quoted = false;

    for (let index = 0; index < line.length; index += 1) {
      const character = line[index];
      if (character === '"') {
        if (quoted && line[index + 1] === '"') {
          value += '"';
          index += 1;
        } else {
          quoted = !quoted;
        }
      } else if (character === ',' && !quoted) {
        fields.push(value.trim());
        value = '';
      } else {
        value += character;
      }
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
    if (!lines.length || parseCsvLine(lines[0]).length < 3) {
      throw new Error('The weekly tax CSV has an invalid header.');
    }

    const parsedRows = new Map();
    for (const line of lines.slice(1)) {
      if (!line.trim()) continue;
      const fields = parseCsvLine(line);
      if (fields.length < 3 || !fields[0]) continue; // Ignore trailing blank spreadsheet rows.

      const earnings = parseAmount(fields[0]);
      const withThreshold = parseAmount(fields[1]);
      const withoutThreshold = parseAmount(fields[2]);
      if (earnings === null || withThreshold === null || withoutThreshold === null || !Number.isInteger(earnings)) {
        throw new Error(`The weekly tax CSV contains an invalid row: ${line}`);
      }
      parsedRows.set(earnings, { withThreshold, withoutThreshold });
    }
    if (!parsedRows.size) throw new Error('The weekly tax CSV contains no withholding rows.');
    rows = parsedRows;
    maxLookUpWeeklyEarnings = Math.max(...rows.keys());
    return rows.size;
  }

  async function loadTable() {
    if (rows.size) return rows.size;
    if (loadPromise) return loadPromise;

    if (typeof module !== 'undefined' && module.exports) {
      const fs = require('node:fs');
      const path = require('node:path');
      return parseCsv(fs.readFileSync(path.join(__dirname, TABLE.version), 'utf8'));
    }

    loadPromise = fetch(new URL(TABLE.version, document.baseURI), { cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw new Error(`Unable to load weekly tax CSV (${response.status}).`);
        return response.text();
      })
      .then(parseCsv)
      .catch(error => {
        loadPromise = null;
        throw error;
      });
    return loadPromise;
  }

  function calculateWithholding(taxableWeeklyEarnings, settings = {}) {
    const earnings = Number(taxableWeeklyEarnings);
    if (!Number.isFinite(earnings) || earnings < 0) {
      return { complete: false, error: 'Weekly taxable earnings must be zero or more.' };
    }
    if (!rows.size) {
      return { complete: false, error: 'The weekly tax table has not loaded.' };
    }

    const weeklyDollars = Math.floor(earnings);
    if (weeklyDollars === 0) {
      return makeResult(earnings, weeklyDollars, 0);
    }
    const row = rows.get(weeklyDollars);
    if (!row) {
      return {
        complete: false,
        error: `No withholding amount is available for weekly earnings of $${weeklyDollars.toLocaleString('en-AU')}. The table covers $1 to $${maxLookUpWeeklyEarnings.toLocaleString('en-AU')}.`
      };
    }

    const payg = settings.taxFreeThreshold === false ? row.withoutThreshold : row.withThreshold;
    return makeResult(earnings, weeklyDollars, payg);
  }

  function makeResult(earnings, weeklyDollars, payg) {
    const studyLoan = 0;
    const total = payg + studyLoan;
    return {
      complete: true,
      taxableWeeklyEarnings: roundMoney(earnings),
      weeklyLookupEarnings: weeklyDollars,
      payg: roundMoney(payg),
      studyLoan,
      totalWithholding: roundMoney(total),
      netPay: roundMoney(earnings - total),
      table: TABLE
    };
  }

  function summarizePay(summary, settings = {}) {
    if (!summary || summary.grossPay === null || summary.taxableEarnings === null) {
      return { complete: false, payg: null, studyLoan: 0, totalWithholding: null, netPay: null, binBonusWithholding: null, netBinBonus: null, table: TABLE };
    }
    const total = calculateWithholding(summary.taxableEarnings, settings);
    if (!total.complete) return total;

    const baseTaxable = Number.isFinite(Number(summary.taxableBaseEarnings))
      ? Number(summary.taxableBaseEarnings)
      : Math.max(0, Number(summary.taxableEarnings) - (Number(summary.taxableBonus) || 0));
    const base = calculateWithholding(baseTaxable, settings);
    if (!base.complete) return base;
    const binBonusWithholding = roundMoney(Math.max(0, total.totalWithholding - base.totalWithholding));
    return {
      ...total,
      binBonusWithholding,
      netBinBonus: roundMoney(Math.max(0, (Number(summary.taxableBonus) || 0) - binBonusWithholding))
    };
  }

  const api = { TABLE, roundMoney, parseCsv, loadTable, calculateWithholding, summarizePay };
  root.TaxTable = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    loadTable();
  }
})(typeof window !== 'undefined' ? window : globalThis);
