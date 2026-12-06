// Keep the timesheet controls mounted while values are saved so keyboard focus
// and the browser's Tab sequence are not reset by a full-screen rerender.
(function () {
  'use strict';

  async function persistAndRefresh() {
    try {
      await saveWeek(currentWeek);
      showToast('Saved to shared timesheet');
      if (route === 'this-week') await renderThisWeek();
    } catch (error) {
      console.error('Unable to save timesheet entry:', error);
      showToast('Could not save — check your connection and try again');
    }
  }

  window.updateEntry = async function (event) {
    const element = event.currentTarget;
    const index = Number(element.dataset.day);
    const key = element.dataset.field;
    let value = element.value;
    if (['jobs', 'breakMinutes', 'trainingHours'].includes(key)) value = value === '' ? 0 : Number(value);
    currentWeek.days[index] ||= Payroll.emptyDay();
    currentWeek.days[index][key] = value;
    currentWeek.updatedAt = new Date().toISOString();
    await persistAndRefresh();
  };

  window.updateTimeEntry = async function (event) {
    const element = event.currentTarget;
    const index = Number(element.dataset.day);
    const key = element.dataset.field;
    currentWeek.days[index] ||= Payroll.emptyDay();
    currentWeek.days[index][key] = element.value;
    currentWeek.updatedAt = new Date().toISOString();
    try {
      // Save each accepted time change immediately, but never replace the input:
      // iOS can emit change while its wheel picker is still being adjusted.
      await saveWeek(currentWeek);
      showToast('Saved to shared timesheet');
      window.refreshThisWeekTotals?.();
    } catch (error) {
      console.error('Unable to save time entry:', error);
      showToast('Could not save — check your connection and try again');
    }
  };

  window.updateWeekAllowance = async function (event) {
    const element = event.currentTarget;
    const value = element.value === '' ? null : Number(element.value);
    currentWeek[element.dataset.weekField] = Number.isFinite(value) && value >= 0 ? value : null;
    currentWeek.updatedAt = new Date().toISOString();
    await persistAndRefresh();
  };

  // Preserve native time-picker operation and keyboard tab navigation.
  document.addEventListener('blur', event => {
    if (event.target.matches('#app input, #app select') &&
        event.relatedTarget instanceof Element &&
        event.relatedTarget.matches('#app input, #app select, #app button')) {
      event.stopImmediatePropagation();
    }
  }, true);
})();
