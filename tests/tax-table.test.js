'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const TaxTable = require('../tax-table.js');

test('tax table metadata identifies the 2026–27 weekly CSV', () => {
  assert.equal(TaxTable.TABLE.financialYear, '2026–27');
  assert.equal(TaxTable.TABLE.effectiveFrom, '2026-07-01');
  assert.equal(TaxTable.TABLE.version, 'weekly-tax-table-2026-27.csv');
});

test('withholding is read from the CSV for both threshold selections', () => {
  assert.equal(TaxTable.calculateWithholding(350, { taxFreeThreshold: true }).payg, 0);
  assert.equal(TaxTable.calculateWithholding(100, { taxFreeThreshold: false }).payg, 15);
  assert.equal(TaxTable.calculateWithholding(563.60, { taxFreeThreshold: true }).payg, 33);
  assert.equal(TaxTable.calculateWithholding(563.60, { taxFreeThreshold: false }).payg, 108);
});

test('CSV values support quoted thousands separators and ignore trailing blank rows', () => {
  const original = 'Weekly earnings,With tax-free threshold,No tax-free threshold\n999,138,248\n"1,000",138,249\n,,\n';
  const count = TaxTable.parseCsv(original);
  assert.equal(count, 2);
  assert.equal(TaxTable.calculateWithholding(1000, { taxFreeThreshold: true }).payg, 138);
  assert.equal(TaxTable.calculateWithholding(1000, { taxFreeThreshold: false }).payg, 249);
  // Restore the repository CSV for tests that share this module instance.
  const fs = require('node:fs');
  const path = require('node:path');
  TaxTable.parseCsv(fs.readFileSync(path.join(__dirname, '..', TaxTable.TABLE.version), 'utf8'));
});

test('earnings above the CSV range are not estimated with a fallback formula', () => {
  assert.equal(TaxTable.calculateWithholding(3401, { taxFreeThreshold: true }).complete, false);
});

test('HELP remains disabled until a verified official Schedule 8 implementation', () => {
  assert.equal(TaxTable.calculateWithholding(563.60, { taxFreeThreshold: true, helpLoan: true }).studyLoan, 0);
});

test('net pay is gross taxable pay less CSV withholding', () => {
  assert.equal(TaxTable.calculateWithholding(563.60, { taxFreeThreshold: true }).netPay, 530.60);
});

test('negative taxable earnings are rejected', () => {
  assert.equal(TaxTable.calculateWithholding(-1, {}).complete, false);
});

test('summary reports the incremental tax attributable to bin bonus', () => {
  const summary = { grossPay: 500, taxableEarnings: 500, taxableBaseEarnings: 400, taxableBonus: 100 };
  const result = TaxTable.summarizePay(summary, { taxFreeThreshold: true });
  const withoutBonus = TaxTable.calculateWithholding(400, { taxFreeThreshold: true });
  assert.equal(result.hoursPayg, withoutBonus.totalWithholding);
  assert.equal(result.binBonusWithholding, result.totalWithholding - withoutBonus.totalWithholding);
  assert.equal(result.netBinBonus, 100 - result.binBonusWithholding);
});
