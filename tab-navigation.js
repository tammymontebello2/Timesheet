// Keep the timesheet controls mounted while values are saved so keyboard focus
// and the browser's Tab sequence are not reset by a full-screen rerender.
(function () {
  'use strict';

  let saveTimer = null;
  let saveChain = Promise.resolve();
  let saveVersion = 0;
  let dirty = false;

  function setSaveStatus(message, failed = false) {
    const status = document.querySelector('#timesheet-save-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('save-error', failed);
  }

  function enqueueWeekSave(version) {
    const snapshot = JSON.parse(JSON.stringify(currentWeek));
    setSaveStatus('Saving changes…');
    const pending = saveChain.catch(() => {}).then(() => saveWeek(snapshot));
    saveChain = pending;
    pending.then(() => {
      if (version === saveVersion) {
        dirty = false;
        setSaveStatus('Saved to shared timesheet');
      }
    }).catch(error => {
      console.error('Unable to save timesheet entry:', error);
      if (version === saveVersion) setSaveStatus('Save failed — check your connection and try again', true);
    });
    return pending;
  }

  function scheduleWeekSave(immediate = false) {
    const version = ++saveVersion;
    dirty = true;
    window.clearTimeout(saveTimer);
    saveTimer = null;
    if (immediate) return enqueueWeekSave(version);
    setSaveStatus('Changes will save automatically…');
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      enqueueWeekSave(version);
    }, 350);
    return Promise.resolve();
  }

  window.flushPendingWeekSave = async function () {
    window.clearTimeout(saveTimer);
    saveTimer = null;
    if (!dirty) return true;
    const version = ++saveVersion;
    try {
      await enqueueWeekSave(version);
      return true;
    } catch (error) {
      console.error('Unable to save timesheet entry:', error);
      setSaveStatus('Save failed — check your connection and try again', true);
      showToast('Could not save — check your connection and try again');
      return false;
    }
  };

  window.updateEntry = async function (event) {
    const element = event.currentTarget;
    const index = Number(element.dataset.day);
    const key = element.dataset.field;
    let value = element.value;
    if (['jobs', 'breakMinutes', 'trainingHours'].includes(key)) value = value === '' ? 0 : Number(value);
    currentWeek.days[index] ||= Payroll.emptyDay();
    currentWeek.days[index][key] = value;
    currentWeek.updatedAt = new Date().toISOString();
    window.refreshThisWeekTotals?.(index);
    await scheduleWeekSave(event.type === 'change');
  };

  window.updateTimeEntry = async function (event) {
    const element = event.currentTarget;
    const index = Number(element.dataset.day);
    const key = element.dataset.field;
    currentWeek.days[index] ||= Payroll.emptyDay();
    currentWeek.days[index][key] = element.value;
    currentWeek.updatedAt = new Date().toISOString();
    window.refreshThisWeekTotals?.(index);
    // Keep the native time picker mounted; debounce wheel input and flush on change.
    await scheduleWeekSave(event.type === 'change');
  };

  window.updateWeekAllowance = async function (event) {
    const element = event.currentTarget;
    const value = element.value === '' ? null : Number(element.value);
    currentWeek[element.dataset.weekField] = Number.isFinite(value) && value >= 0 ? value : null;
    currentWeek.updatedAt = new Date().toISOString();
    window.refreshThisWeekTotals?.();
    await scheduleWeekSave(event.type === 'change');
  };

  window.addEventListener('pagehide', () => {
    if (dirty) window.flushPendingWeekSave();
  });
})();
