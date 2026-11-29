const testCases = `
  test('hours-based withholding excludes the bin bonus', () => {
    const summary = { grossPay: 500, taxableEarnings: 500, taxableBaseEarnings: 400,
      taxableHourly: 300, taxableTraining: 50, taxableAllowances: 50,
      taxableBonus: 100, grossBonus: 100, mealGross: 18, phoneAllowance: 25,
      mealAllowanceTaxable: false, phoneAllowanceTaxable: false };
    const result = TaxTable.summarizePay(summary, { taxFreeThreshold: true });
    assert.equal(result.hoursPayg, TaxTable.calculateWithholding(400, { taxFreeThreshold: true }).payg);
    assert.equal(result.totalWithholding, TaxTable.calculateWithholding(500, { taxFreeThreshold: true }).payg);
    assert.equal(result.binBonusWithholding, result.totalWithholding - result.hoursPayg);
  });
  test('net pay adds back non-taxable phone and meal allowances', () => {
    const summary = { grossPay: 543, taxableEarnings: 500, taxableHourly: 300,
      taxableTraining: 50, taxableAllowances: 50, taxableBonus: 100, grossBonus: 100,
      mealGross: 18, phoneAllowance: 25, mealAllowanceTaxable: false, phoneAllowanceTaxable: false };
    const result = TaxTable.summarizePay(summary, { taxFreeThreshold: true });
    assert.equal(result.nonTaxableAllowances, 43);
    assert.equal(result.estimatedNetPay, 500 - result.totalWithholding + 43);
  });
`;
