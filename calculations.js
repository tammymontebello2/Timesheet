/* Pure time and earnings calculations. PAYG is deliberately handled by the later official-table module. */
(function (root) {
  'use strict';

  function dayDate(startDate, dayIndex) {
    const date = new Date(`${startDate}T12:00:00`);
    date.setDate(date.getDate() + dayIndex);
    return date.toISOString().slice(0, 10);
  }
  function getWeekStart(date = new Date()) {
    const d = new Date(date);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 1) % 7));
    return d.toISOString().slice(0, 10);
  }
  function emptyDay() { return { start: '', finish: '', breakMinutes: 0, jobs: 0, mealOverride: 'auto' }; }
  function emptyWeek(startDate) {
    return { startDate, days: Array.from({ length: 7 }, emptyDay), phoneAllowance: null, otherAllowance: null, updatedAt: new Date().toISOString() };
  }
  function timeToMinutes(value) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value || '')) return null;
    const [hours, minutes] = value.split(':').map(Number);
    return hours * 60 + minutes;
  }
  function ratesAreValid(settings) {
    return ['normalRate', 'timeHalfRate', 'doubleRate'].every(key => Number.isFinite(Number(settings[key])) && settings[key] !== null && settings[key] !== '');
  }
  function calculateDay(entry = emptyDay(), settings = {}) {
    const jobs = Number(entry.jobs ?? 0);
    const breakMinutes = Number(entry.breakMinutes ?? 0);
    const result = {
      complete: false, hasShift: Boolean(entry.start || entry.finish), errors: [],
      shiftHours: 0, paidHours: 0, normalHours: 0, timeHalfHours: 0, doubleHours: 0,
      mealEligible: false, mealApplies: false, grossHourly: null, grossBonus: 0,
      mealGross: 0, grossTotal: null
    };
    if (!Number.isInteger(jobs) || jobs < 0) result.errors.push('Jobs must be a whole number of 0 or more.');
    if (!Number.isInteger(breakMinutes) || breakMinutes < 0) result.errors.push('Break must be a whole number of minutes of 0 or more.');
    if (result.errors.length) return result;
    result.grossBonus = jobs * Math.max(0, Number(settings.bonusRate) || 0);

    if (!entry.start && !entry.finish) {
      // A bonus-only day is valid; no shift/allowance is inferred without times.
      result.complete = true;
      result.grossTotal = result.grossBonus;
      return result;
    }
    if (!entry.start || !entry.finish) {
      result.errors.push('Enter both a start and finish time.');
      return result;
    }
    const start = timeToMinutes(entry.start), finish = timeToMinutes(entry.finish);
    if (start === null || finish === null) {
      result.errors.push('Enter valid 24-hour times.');
      return result;
    }
    if (finish <= start) {
      result.errors.push('Finish must be later than start. Overnight shifts are not supported.');
      return result;
    }
    if (breakMinutes > finish - start) {
      result.errors.push('Break cannot be longer than the shift.');
      return result;
    }

    result.complete = true;
    result.shiftHours = (finish - start) / 60;
    result.paidHours = result.shiftHours - breakMinutes / 60;
    result.normalHours = Math.min(8, result.paidHours);
    result.timeHalfHours = Math.min(2, Math.max(0, result.paidHours - 8));
    result.doubleHours = Math.max(0, result.paidHours - 10);
    result.mealEligible = result.paidHours >= 10;
    result.mealApplies = entry.mealOverride === 'yes' || (entry.mealOverride !== 'no' && result.mealEligible);
    result.mealGross = result.mealApplies ? Math.max(0, Number(settings.mealAllowanceAmount) || 0) : 0;

    if (ratesAreValid(settings)) {
      result.grossHourly = result.normalHours * Number(settings.normalRate)
        + result.timeHalfHours * Number(settings.timeHalfRate)
        + result.doubleHours * Number(settings.doubleRate);
      result.grossTotal = result.grossHourly + result.grossBonus + result.mealGross;
    } else if (result.paidHours === 0) {
      result.grossHourly = 0;
      result.grossTotal = result.grossBonus + result.mealGross;
    }
    return result;
  }
  function summarizeWeek(week, settings = {}) {
    const sourceDays = week?.days || Array.from({ length: 7 }, emptyDay);
    const days = Array.from({ length: 7 }, (_, index) => calculateDay(sourceDays[index] || emptyDay(), settings));
    const sum = key => days.reduce((total, day) => total + day[key], 0);
    const jobs = days.reduce((total, day) => total + (Number(day.errors.some(e => e.startsWith('Jobs')) ? 0 : sourceDays[days.indexOf(day)]?.jobs) || 0), 0);
    const grossBonus = jobs * Math.max(0, Number(settings.bonusRate) || 0);
    const mealCount = days.filter(day => day.mealApplies).length;
    const mealGross = days.reduce((total, day) => total + day.mealGross, 0);
    const phoneAllowance = validAllowance(week?.phoneAllowance);
    const otherAllowance = validAllowance(week?.otherAllowance);
    const hourlyRatesMissing = sum('paidHours') > 0 && !ratesAreValid(settings);
    const invalidDays = days.some(day => day.errors.length > 0);
    const hourlyGross = hourlyRatesMissing || invalidDays ? null : sum('grossHourly');
    const grossPay = hourlyGross === null ? null : hourlyGross + grossBonus + mealGross + phoneAllowance + otherAllowance;
    const taxableHourly = hourlyGross;
    const taxableBonus = grossBonus; // Bin/job bonus is taxable per the app's confirmed rules.
    const taxableAllowances = (settings.mealAllowanceTaxable ? mealGross : 0)
      + (settings.phoneAllowanceTaxable ? phoneAllowance : 0)
      + (settings.otherAllowanceTaxable ? otherAllowance : 0);
    const taxableEarnings = taxableHourly === null ? null : taxableHourly + taxableBonus + taxableAllowances;
    return {
      days,
      hours: { paid: sum('paidHours'), normal: sum('normalHours'), timeHalf: sum('timeHalfHours'), double: sum('doubleHours') },
      jobs, grossBonus, mealCount, mealGross, phoneAllowance, otherAllowance,
      hourlyGross, grossPay, taxableHourly, taxableBonus, taxableAllowances, taxableEarnings,
      hourlyRatesMissing, incompleteDays: days.filter(day => day.errors.length).length,
      completedShifts: days.filter(day => day.hasShift && day.complete).length
    };
  }
  function validAllowance(value) {
    const amount = Number(value);
    return Number.isFinite(amount) && amount >= 0 ? amount : 0;
  }
  function formatMoney(value) {
    return new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(value);
  }
  function formatHours(value) { return `${Number(Number(value).toFixed(2))} h`; }

  const api = { dayDate, getWeekStart, emptyDay, emptyWeek, calculateDay, summarizeWeek, formatMoney, formatHours, ratesAreValid };
  root.Payroll = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
