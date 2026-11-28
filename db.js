const DB_NAME = 'timesheet-pay';
const DB_VERSION = 1;
const DEFAULT_SETTINGS = Object.freeze({
  id: 'settings', employeeName: '', normalRate: null, timeHalfRate: null, doubleRate: null,
  bonusRate: 11.5, trainingAllowanceRate: null, mealAllowanceAmount: null, mealAllowanceTaxable: false,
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
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
}
function dbRequest(storeName, mode, action) {
  return openDatabase().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode), request = action(tx.objectStore(storeName));
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    tx.onabort = () => reject(tx.error || new Error('Storage transaction failed'));
  }));
}
async function getSettings() { return { ...DEFAULT_SETTINGS, ...(await dbRequest('settings', 'readonly', s => s.get('settings')) || {}) }; }
function saveSettings(settings) { return dbRequest('settings', 'readwrite', s => s.put({ ...settings, id: 'settings' })); }
function getWeek(startDate) { return dbRequest('weeks', 'readonly', s => s.get(startDate)); }
function saveWeek(week) { return dbRequest('weeks', 'readwrite', s => s.put(week)); }
function getAllWeeks() { return dbRequest('weeks', 'readonly', s => s.getAll()); }
function getMeta(key) { return dbRequest('meta', 'readonly', s => s.get(key)); }
function saveMeta(key, value) { return dbRequest('meta', 'readwrite', s => s.put({ key, value })); }
async function deleteWeek(startDate) { return dbRequest('weeks', 'readwrite', s => s.delete(startDate)); }
