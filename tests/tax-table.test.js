'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const TaxTable = require('../tax-table.js');
test('tax table metadata identifies staged 2026–27 source', () => { assert.equal(TaxTable.TABLE.financialYear, '2026–27'); assert.equal(TaxTable.TABLE.effectiveFrom, '2026-07-01'); });
test('tax-free threshold removes withholding below weekly threshold', () => { assert.equal(TaxTable.calculateWithholding(350, { taxFreeThreshold: true, helpLoan: false }).payg, 0); });
test('no tax-free threshold applies withholding from first dollar', () => { assert.equal(TaxTable.calculateWithholding(100, { taxFreeThreshold: false, helpLoan: false }).payg, 15); });
test('help remains blocked until verified official Schedule 8 implementation', () => { assert.equal(TaxTable.calculateWithholding(563.60, { taxFreeThreshold: true, helpLoan: true }).studyLoan, 0); });
test('net pay is gross taxable pay less withholding', () => { assert.equal(TaxTable.calculateWithholding(563.60, { taxFreeThreshold: true, helpLoan: false }).netPay, 533.6); });
test('negative taxable earnings are rejected', () => { assert.equal(TaxTable.calculateWithholding(-1, {}).complete, false); });
test('summary reports the incremental tax attributable to bin bonus', () => {
  const summary = { grossPay: 500, taxableEarnings: 500, taxableBaseEarnings: 400, taxableBonus: 100 };
  const result = TaxTable.summarizePay(summary, { taxFreeThreshold: true });
  const withoutBonus = TaxTable.calculateWithholding(400, { taxFreeThreshold: true });
  assert.equal(result.binBonusWithholding, result.totalWithholding - withoutBonus.totalWithholding);
  assert.equal(result.netBinBonus, 100 - result.binBonusWithholding);
});
