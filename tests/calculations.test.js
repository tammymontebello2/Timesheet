'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Payroll = require('../calculations.js');
const settings = { normalRate: 20, timeHalfRate: 30, doubleRate: 40, bonusRate: 11.5, trainingAllowanceRate: 25, mealAllowanceAmount: 18, mealAllowanceTaxable: false, phoneAllowanceTaxable: false, otherAllowanceTaxable: false };
const shift = (start, finish, extra = {}) => ({ ...Payroll.emptyDay(), start, finish, ...extra });
test('new weeks contain Saturday and Monday–Friday only', () => {
  assert.equal(Payroll.emptyWeek('2026-11-28').days.length, 6);
  assert.deepEqual(Array.from({ length: 6 }, (_, index) => Payroll.dayDate('2026-11-28', index)), ['2026-11-28', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
});
test('weekday shift has 8 ordinary hours at 8 paid hours', () => {
  const result = Payroll.calculateDay(shift('08:00', '16:00'), settings); assert.equal(result.normalHours, 8); assert.equal(result.timeHalfHours, 0); assert.equal(result.doubleHours, 0); assert.equal(result.grossHourly, 160);
});
test('weekday overtime is 8 normal, 2 at 1.5x, then double time', () => {
  const nine = Payroll.calculateDay(shift('08:00', '17:00'), settings); assert.deepEqual([nine.normalHours, nine.timeHalfHours, nine.doubleHours], [8, 1, 0]);
  const eleven = Payroll.calculateDay(shift('06:00', '17:00'), settings); assert.deepEqual([eleven.normalHours, eleven.timeHalfHours, eleven.doubleHours], [8, 2, 1]);
});
test('Saturday has no normal hours, first 2 at 1.5x and remainder double time', () => {
  const two = Payroll.calculateDay(shift('08:00', '10:00'), settings, { saturday: true }); assert.deepEqual([two.normalHours, two.timeHalfHours, two.doubleHours], [0, 2, 0]); assert.equal(two.grossHourly, 60);
  const five = Payroll.calculateDay(shift('08:00', '13:00'), settings, { saturday: true }); assert.deepEqual([five.normalHours, five.timeHalfHours, five.doubleHours], [0, 2, 3]); assert.equal(five.grossHourly, 180);
});
test('weekly totals apply Saturday-specific bands and weekday bands independently', () => {
  const week = Payroll.emptyWeek('2026-11-28'); week.days[0] = shift('08:00', '13:00'); week.days[1] = shift('08:00', '17:00');
  const result = Payroll.summarizeWeek(week, settings); assert.deepEqual(result.hours, { paid: 14, normal: 8, timeHalf: 3, double: 3, training: 0 }); assert.equal(result.hourlyGross, 370);
});
test('break is deducted before Saturday overtime bands', () => {
  const result = Payroll.calculateDay(shift('08:00', '11:00', { breakMinutes: 60 }), settings, { saturday: true }); assert.deepEqual([result.paidHours, result.timeHalfHours, result.doubleHours], [2, 2, 0]);
});
test('meal allowance eligibility and manual override are preserved', () => {
  const tenHours = Payroll.calculateDay(shift('07:00', '17:00'), settings); assert.equal(tenHours.mealEligible, true); assert.equal(tenHours.mealGross, 18);
  assert.equal(Payroll.calculateDay(shift('08:00', '16:00', { mealOverride: 'yes' }), settings).mealGross, 18); assert.equal(Payroll.calculateDay(shift('07:00', '17:00', { mealOverride: 'no' }), settings).mealGross, 0);
});
test('bin bonuses and weekly allowances contribute to gross and taxable totals', () => {
  const week = Payroll.emptyWeek('2026-11-28'); week.days[1] = shift('08:00', '16:00', { jobs: 3 }); week.phoneAllowance = 25; week.otherAllowance = 7;
  const result = Payroll.summarizeWeek(week, { ...settings, phoneAllowanceTaxable: true, otherAllowanceTaxable: true }); assert.equal(result.grossBonus, 34.5); assert.equal(result.grossPay, 226.5); assert.equal(result.taxableEarnings, 226.5);
});
test('training allowance hours are paid at configured hourly rate and included as taxable earnings', () => {
  const week = Payroll.emptyWeek('2026-11-28'); week.days[1] = { ...Payroll.emptyDay(), trainingHours: 2 };
  const result = Payroll.summarizeWeek(week, settings); assert.equal(result.trainingGross, 50); assert.equal(result.grossPay, 50); assert.equal(result.taxableTraining, 50); assert.equal(result.taxableEarnings, 50);
});
test('configured phone allowance is not added unless entered in that week', () => {
  const week = Payroll.emptyWeek('2026-11-28'); week.days[1] = shift('08:00', '16:00'); assert.equal(Payroll.summarizeWeek(week, { ...settings, phoneAllowanceAmount: 100 }).phoneAllowance, 0);
});
test('overnight shifts and negative values block gross pay', () => {
  const week = Payroll.emptyWeek('2026-11-28'); week.days[0] = shift('22:00', '06:00'); assert.equal(Payroll.calculateDay(week.days[0], settings, { saturday: true }).errors.length, 1);
  assert.equal(Payroll.summarizeWeek(week, settings).grossPay, null); assert.ok(Payroll.calculateDay(shift('08:00', '16:00', { jobs: -1 }), settings).errors.length);
});
test('worked hours without rates do not show gross pay as complete', () => {
  const week = Payroll.emptyWeek('2026-11-28'); week.days[1] = shift('08:00', '16:00'); const result = Payroll.summarizeWeek(week, { bonusRate: 11.5 }); assert.equal(result.hourlyRatesMissing, true); assert.equal(result.grossPay, null);
});
