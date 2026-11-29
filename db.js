const DB_NAME = 'timesheet-pay';
const DB_VERSION = 1;
const DEFAULT_SETTINGS = Object.freeze({
  id: 'settings', employeeName: '', normalRate: 33.60, timeHalfRate: 50.40, doubleRate: 67.20,
  bonusRate: 11.50, trainingAllowanceRate: 2, mealAllowanceAmount: 24.90, mealAllowanceTaxable: false,
  phoneAllowanceAmount: null, phoneAllowanceTaxable: false, otherAllowanceAmount: null, otherAllowanceTaxable: false,
  taxFreeThreshold: true, helpLoan: false, taxFinancialYear: '', taxEffectiveDate: '', taxTableVersion: ''
});
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('weeks')) db.createObjectStore('weeks', { keyPath: 'startDate' });
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function dbRequest(storeName, mode, action) {
  return openDatabase().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode), request = action(tx.objectStore(storeName));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    tx.onabort = () => reject(tx.error || new Error('Storage transaction failed'));
  }));
}
async function getSettings() {
  const saved = await dbRequest('settings', 'readonly', store => store.get('settings')) || {};
  const settings = { ...DEFAULT_SETTINGS, ...saved };
  // Fill missing legacy values with the defaults without overwriting user-entered rates.
  for (const key of ['normalRate', 'timeHalfRate', 'doubleRate', 'bonusRate', 'trainingAllowanceRate', 'mealAllowanceAmount']) {
    if (settings[key] === null || settings[key] === undefined || settings[key] === '') settings[key] = DEFAULT_SETTINGS[key];
  }
  return settings;
}
function saveSettings(settings) { return dbRequest('settings', 'readwrite', store => store.put({ ...settings, id: 'settings' })); }
function getWeek(startDate) { return dbRequest('weeks', 'readonly', store => store.get(startDate)); }
function saveWeek(week) { return dbRequest('weeks', 'readwrite', store => store.put(week)); }
function getAllWeeks() { return dbRequest('weeks', 'readonly', store => store.getAll()); }
function getMeta(key) { return dbRequest('meta', 'readonly', store => store.get(key)); }
function saveMeta(key, value) { return dbRequest('meta', 'readwrite', store => store.put({ key, value })); }
async function deleteWeek(startDate) { return dbRequest('weeks', 'readwrite', store => store.delete(startDate)); }
