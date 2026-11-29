// Load the CSV before the app initializes settings and renders pay summaries.
// This keeps the tax lookup synchronous for the existing summary calculations.
(function () {
  'use strict';
  const getSettings = window.getSettings;
  window.getSettings = async function (...args) {
    await window.TaxTable.loadTable();
    return getSettings.apply(this, args);
  };
})();
