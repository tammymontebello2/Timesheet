/* Pure payroll/time calculations. Tax is intentionally handled by a separate official table module in Stage 4. */
(function (root) {
  'use strict';
  function dayDate(startDate, dayIndex) { const d = new Date(`${startDate}T12:00:00`); d.setDate(d.getDate() + dayIndex); return d.toISOString().slice(0, 10); }
  function getWeekStart(date = new Date()) {
    const d = new Date(date); d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 1) % 7));
    return d.toISOString().slice(0, 10);
  }
  function emptyDay() { return { start: '', finish: '', breakMinutes: 0, jobs: 0, mealOverride: 'auto' }; }
  function emptyWeek(startDate) { return { startDate, days: Array.from({ length: 7 }, emptyDay), phoneAllowance: null, otherAllowance: null, updatedAt: new Date().toISOString() }; }
  function timeToMinutes(value) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value || '')) return null; const [h,m] = value.split(':').map(Number); return h * 60 + m; }
  function calculateDay(entry, settings = {}) {
    const jobs = Number(entry.jobs || 0), breakMinutes = Number(entry.breakMinutes || 0);
    const result = { complete: false, errors: [], shiftHours: 0, paidHours: 0, normalHours: 0, timeHalfHours: 0, doubleHours: 0, mealEligible: false, mealApplies: false, grossHourly: null, grossBonus: jobs * Number(settings.bonusRate || 0) };
    if (!entry.start && !entry.finish) { if (jobs < 0 || !Number.isInteger(jobs)) result.errors.push('Jobs must be a whole number of 0 or more.'); return result; }
    if (!entry.start || !entry.finish) { result.errors.push('Enter both a start and finish time.'); return result; }
    const start = timeToMinutes(entry.start), finish = timeToMinutes(entry.finish);
    if (start === null || finish === null) { result.errors.push('Enter valid 24-hour times.'); return result; }
    if (finish <= start) { result.errors.push('Finish must be later than start. Overnight shifts are not supported.'); return result; }
    if (!Number.isInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > finish - start) { result.errors.push('Break must be a whole number of minutes no longer than the shift.'); return result; }
    if (!Number.isInteger(jobs) || jobs < 0) { result.errors.push('Jobs must be a whole number of 0 or more.'); return result; }
    result.complete = true;
    result.shiftHours = (finish - start) / 60;
    result.paidHours = result.shiftHours - breakMinutes / 60;
    result.normalHours = Math.min(8, result.paidHours);
    result.timeHalfHours = Math.min(2, Math.max(0, result.paidHours - 8));
    result.doubleHours = Math.max(0, result.paidHours - 10);
    result.mealEligible = result.paidHours >= 10;
    result.mealApplies = entry.mealOverride === 'yes' || (entry.mealOverride === 'auto' && result.mealEligible);
    if (settings.normalRate != null && settings.timeHalfRate != null && settings.doubleRate != null) {
      result.grossHourly = result.normalHours * settings.normalRate + result.timeHalfHours * settings.timeHalfRate + result.doubleHours * settings.doubleRate;
    }
    return result;
  }
  function summarizeWeek(week, settings = {}) {
    const days = (week?.days || Array.from({length:7}, emptyDay)).map(day => calculateDay(day, settings));
    const sum = key => days.reduce((total, d) => total + d[key], 0);
    const jobs = (week?.days || []).reduce((n, d) => n + (Number(d.jobs) || 0), 0);
    const grossBonus = jobs * Number(settings.bonusRate || 0);
    const mealCount = days.filter(d => d.mealApplies).length;
    return { days, hours: { paid: sum('paidHours'), normal: sum('normalHours'), timeHalf: sum('timeHalfHours'), double: sum('doubleHours') }, jobs, grossBonus, mealCount, mealGross: mealCount * Number(settings.mealAllowanceAmount || 0), incompleteDays: days.filter(d => d.errors.length).length, grossHourly: days.every(d => d.grossHourly !== null) ? sum('grossHourly') : null };
  }
  function formatMoney(value) { return new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(value); }
  function formatHours(value) { return `${Number(value.toFixed(2))} h`; }
  root.Payroll = { dayDate, getWeekStart, emptyDay, emptyWeek, calculateDay, summarizeWeek, formatMoney, formatHours };
})(window);
