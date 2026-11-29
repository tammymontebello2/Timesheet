'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const TaxTable = require('../tax-table.js');

test('Summary attributes table withholding to hours first and bin bonus by difference', () => {
  const summary = {
    grossPay: 700,
    taxableEarnings: 700,
    taxableHourly: 500,
    taxableTraining: 50,
    taxableAllowances: 0,
    taxableBonus: 150,
    grossBonus: 150,
    mealGross: 20,
    phoneAllowance: 30
  };
  const result = TaxTable.summarizePay(summary, {
    taxFreeThreshold: true,
    mealAllowanceTaxable: false,
    phoneAllowanceTaxable: false
  });
  const hoursTax = TaxTable.calculateWithholding(550, { taxFreeThreshold: true }).totalWithholding;
  const totalTax = TaxTable.calculateWithholding(700, { taxFreeThreshold: true }).totalWithholding;

  assert.equal(result.hoursPayg, hoursTax);
  assert.equal(result.binBonusWithholding, totalTax - hoursTax);
  assert.equal(result.netBinBonus, 150 - (totalTax - hoursTax));
  assert.equal(result.nonTaxableAllowances, 50);
  assert.equal(result.estimatedNetPay, 700 - totalTax + 50);
});

test('taxable allowances stay in taxable total, while only non-taxable phone and meal amounts are added back', () => {
  const summary = {
    grossPay: 740,
    taxableEarnings: 690,
    taxableHourly: 500,
    taxableTraining: 50,
    taxableAllowances: 40,
    taxableBonus: 100,
    grossBonus: 100,
    mealGross: 20,
    phoneAllowance: 30
  };
  const result = TaxTable.summarizePay(summary, {
    taxFreeThreshold: true,
    mealAllowanceTaxable: false,
    phoneAllowanceTaxable: true
  });
  const totalTax = TaxTable.calculateWithholding(690, { taxFreeThreshold: true }).totalWithholding;

  assert.equal(result.nonTaxableAllowances, 20);
  assert.equal(result.estimatedNetPay, 690 - totalTax + 20);
});
