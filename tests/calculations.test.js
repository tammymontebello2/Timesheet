'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Payroll = require('../calculations.js');
const settings = { normalRate: 20, timeHalfRate: 30, doubleRate: 40, bonusRate: 11.5, mealAllowanceAmount: 18, mealAllowanceTaxable: false, phoneAllowanceTaxable: false, otherAllowanceTaxable: false };
const shift = (start, finish, extra = {}) => ({ ...Payroll.emptyDay(), start, finish, ...extra });

test('calculates exactly 8 paid hours as ordinary time', () => {
  const result = Payroll.calculateDay(shift('08:00', '16:00'), settings);
  assert.equal(result.paidHours, 8);
  assert.equal(result.normalHours, 8);
  assert.equal(result.timeHalfHours, 0);
  assert.equal(result.doubleHours, 0);
  assert.equal(result.grossHourly, 160);
});
test('calculates 9 hours with one hour at time and a half', () => {
  const result = Payroll.calculateDay(shift('08:00', '17:00'), settings);
  assert.equal(result.normalHours, 8);
  assert.equal(result.timeHalfHours, 1);
  assert.equal(result.doubleHours, 0);
  assert.equal(result.grossHourly, 190);
});
test('calculates 10 hours and auto-applies meal allowance at threshold', () => {
  const result = Payroll.calculateDay(shift('07:00', '17:00'), settings);
  assert.equal(result.timeHalfHours, 2);
  assert.equal(result.doubleHours, 0);
  assert.equal(result.mealEligible, true);
  assert.equal(result.mealGross, 18);
  assert.equal(result.grossTotal, 258);
});
test('calculates double time beyond 10 hours', () => {
  const result = Payroll.calculateDay(shift('06:00', '17:00'), settings);
  assert.equal(result.normalHours, 8);
  assert.equal(result.timeHalfHours, 2);
  assert.equal(result.doubleHours, 1);
  assert.equal(result.grossHourly, 260);
});
test('deducts unpaid break before overtime bands', () => {
  const result = Payroll.calculateDay(shift('08:00', '18:00', { breakMinutes: 60 }), settings);
  assert.equal(result.paidHours, 9);
  assert.equal(result.timeHalfHours, 1);
});
test('overtime bands are applied independently to each shift', () => {
  const week = Payroll.emptyWeek('2026-11-28');
  week.days[0] = shift('08:00', '17:00');
  week.days[1] = shift('08:00', '17:00');
  const result = Payroll.summarizeWeek(week, settings);
  assert.equal(result.hours.normal, 16);
  assert.equal(result.hours.timeHalf, 2);
  assert.equal(result.hourlyGross, 380);
});
test('meal allowance manual override can apply below threshold or suppress eligibility', () => {
  assert.equal(Payroll.calculateDay(shift('08:00', '16:00', { mealOverride: 'yes' }), settings).mealGross, 18);
  assert.equal(Payroll.calculateDay(shift('07:00', '17:00', { mealOverride: 'no' }), settings).mealGross, 0);
});
test('bonus and manually entered weekly allowances contribute to gross and taxable totals', () => {
  const week = Payroll.emptyWeek('2026-11-28');
  week.days[0] = shift('08:00', '16:00', { jobs: 3 });
  week.phoneAllowance = 25;
  week.otherAllowance = 7;
  const result = Payroll.summarizeWeek(week, { ...settings, phoneAllowanceTaxable: true, otherAllowanceTaxable: true });
  assert.equal(result.grossBonus, 34.5);
  assert.equal(result.grossPay, 226.5);
  assert.equal(result.taxableEarnings, 226.5);
});
test('weekly phone allowance is not included unless explicitly entered', () => {
  const week = Payroll.emptyWeek('2026-11-28');
  week.days[0] = shift('08:00', '16:00');
  assert.equal(Payroll.summarizeWeek(week, { ...settings, phoneAllowanceAmount: 100 }).phoneAllowance, 0);
});
test('invalid overnight shifts and negative values block gross pay', () => {
  const week = Payroll.emptyWeek('2026-11-28');
  week.days[0] = shift('22:00', '06:00');
  assert.equal(Payroll.calculateDay(week.days[0], settings).errors.length, 1);
  assert.equal(Payroll.summarizeWeek(week, settings).grossPay, null);
  assert.ok(Payroll.calculateDay(shift('08:00', '16:00', { jobs: -1 }), settings).errors.length);
});
test('gross pay is not shown as a complete estimate when worked hours lack rates', () => {
  const week = Payroll.emptyWeek('2026-11-28');
  week.days[0] = shift('08:00', '16:00');
  const result = Payroll.summarizeWeek(week, { bonusRate: 11.5 });
  assert.equal(result.hourlyRatesMissing, true);
  assert.equal(result.grossPay, null);
});
