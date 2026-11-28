# Timesheet & Pay Calculator

An offline-first, iPhone-oriented weekly timesheet and pay calculator. It has no accounts, server-side storage, sync, backup, export, or payroll history.

## Run locally

Serve the repository over HTTP (service workers do not work from a `file://` URL):

```sh
python3 -m http.server 4173
```

Open `http://localhost:4173`. To try on iPhone, the site needs to be served over HTTPS; open it in Safari and use **Share → Add to Home Screen**. Data remains in that browser's local IndexedDB.

## Stage 3 implemented

- Four-screen navigation: This Week, Pay Summary, Last Week, Settings.
- Saturday–Friday timesheet with one shift per day; overnight shifts are rejected.
- Per-day break and job inputs, meal allowance eligibility and manual override.
- Daily and weekly overtime hour calculations and gross hourly earnings.
- Weekly phone and other allowance fields; they are included only when entered for that week.
- Earnings breakdown with ordinary, time-and-a-half, double-time, bonus, meal, phone and other allowance totals.
- Taxable-earnings breakdown based on configurable allowance tax treatment.
- Separate gross bonus display. Net bonus/tax allocation and total PAYG wait for official tax-table implementation; no tax is guessed.
- IndexedDB storage, PWA manifest and offline service worker.
- Node.js calculation tests in `tests/calculations.test.js`.

## Run calculation tests

Use Node.js 18 or newer:

```sh
node --test tests/calculations.test.js
```

## Important

PAYG and net pay are not implemented yet. Stage 4 must integrate and validate the official ATO weekly table for the relevant financial year before tax results are shown. Allowance tax treatment should be checked against payslips and ATO rules. This app provides estimates, not payroll advice.
