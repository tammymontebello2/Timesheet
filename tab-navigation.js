// Keep the timesheet controls mounted while values are saved so keyboard focus
// and the browser's Tab sequence are not reset by a full-screen rerender.
(function () {
  'use strict';

  window.updateEntry = async function (event) {
    const element = event.currentTarget;
    const index = Number(element.dataset.day);
    const key = element.dataset.field;
    let value = element.value;
    if (['jobs', 'breakMinutes', 'trainingHours'].includes(key)) {
      value = value === '' ? 0 : Number(value);
    }
    currentWeek.days[index] ||= Payroll.emptyDay();
    currentWeek.days[index][key] = value;
    currentWeek.updatedAt = new Date().toISOString();
    await saveWeek(currentWeek);
  };

  window.updateTimeEntry = async function (event) {
    const element = event.currentTarget;
    const index = Number(element.dataset.day);
    const key = element.dataset.field;
    currentWeek.days[index] ||= Payroll.emptyDay();
    currentWeek.days[index][key] = element.value;
    currentWeek.updatedAt = new Date().toISOString();
    await saveWeek(currentWeek);
  };

  window.updateWeekAllowance = async function (event) {
    const element = event.currentTarget;
    const value = element.value === '' ? null : Number(element.value);
    currentWeek[element.dataset.weekField] = Number.isFinite(value) && value >= 0 ? value : null;
    currentWeek.updatedAt = new Date().toISOString();
    await saveWeek(currentWeek);
  };

  // The main app rerenders on time-field blur. Skip that rerender when focus is
  // moving to another control in the app, which otherwise interrupts Tab.
  document.addEventListener('blur', event => {
    if (event.target.matches('#app input, #app select') &&
        event.relatedTarget instanceof Element &&
        event.relatedTarget.matches('#app input, #app select, #app button')) {
      event.stopImmediatePropagation();
    }
  }, true);
})();
