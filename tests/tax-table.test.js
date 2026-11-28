(function () {
  'use strict';

  const source = require('./calculations.js');
  const TaxTable = require('../tax-table.js');

  test('tax table metadata identifies staged 2026–27 source', () => {
    assert.equal(TaxTable.TABLE.financialYear, '2026–27');
    assert.equal(TaxTable.TABLE.effectiveFrom, '2026-07-01');
  });

  test('tax-free threshold removes withholding below weekly threshold', () => {
    const result = TaxTable.calculateWithholding(350, { taxFreeThreshold: true, helpLoan: false });
    assert.equal(result.payg, 0);
  });

  test('no tax-free threshold applies withholding from first dollar', () => {
    const result = TaxTable.calculateWithholding(100, { taxFreeThreshold: false, helpLoan: false });
    assert.equal(result.payg, 15);
  });

  test('help remains blocked until verified official Schedule 8 implementation', () => {
    const result = TaxTable.calculateWithholding(563.60, { taxFreeThreshold: true, helpLoan: true });
    assert.equal(result.studyLoan, 0);
  });

  test('net pay is gross taxable pay less withholding', () => {
    const result = TaxTable.calculateWithholding(563.60, { taxFreeThreshold: true, helpLoan: false });
    assert.equal(result.netPay, 533.6);
  });

  test('negative taxable earnings are rejected', () => {
    assert.equal(TaxTable.calculateWithholding(-1, {}).complete, false);
  });
})(typeof globalThis !== 'undefined' ? undefined : undefined);
