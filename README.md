# Timesheet & Pay Calculator

An offline-first, iPhone-oriented weekly timesheet and pay calculator. It has no accounts, server-side storage, sync, backup, export, or payroll history.

## Run locally

Serve the repository over HTTP (service workers do not work from a `file://` URL):

```sh
python3 -m http.server 4173
```

Then open `http://localhost:4173` in a browser. On iPhone, deploy the static files to HTTPS, open the URL in Safari, and use **Share → Add to Home Screen**. Data remains in that browser's local IndexedDB.

## Current implementation

- Four-screen navigation: This Week, Pay Summary, Last Week, Settings.
- Saturday–Friday timesheet with one shift per day; overnight shifts are rejected.
- Per-day break and job inputs, meal allowance eligibility and manual override.
- Pure time/overtime calculations in `calculations.js`.
- Settings and week data persisted using IndexedDB.
- PWA manifest and offline service worker.
- Tax is deliberately not calculated until an official ATO table is integrated and validated. The summary labels the missing tax allocation rather than inventing a value.

## Stages still needed

1. Add automated tests and validate on iPhone Safari.
2. Integrate and test the complete official ATO weekly table for the configured financial year, including HELP and threshold settings.
3. Complete PAYG, bonus tax allocation, net pay, and regression tests against official ATO examples.
4. Review rollover and missed-week scenarios on real devices.

Tax treatment of allowances should be checked against payslips and ATO rules. All results are estimates, not payroll advice.
