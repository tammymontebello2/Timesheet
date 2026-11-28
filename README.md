# Timesheet & Pay Calculator

An offline-first, iPhone-oriented weekly timesheet and pay calculator. It has no accounts, server-side storage, sync, backup, export, or payroll history.

## Stage 3 update

- Saturday uses **no ordinary time**: the first 2 paid hours use the configured time-and-a-half rate; every paid hour after that uses the configured double-time rate.
- Sunday is removed from the timesheet. The work-week UI is Saturday, then Monday–Friday.
- Day names are shown at the top of each daily entry card.
- Existing seven-day stored weeks are migrated by retaining Saturday and Monday–Friday entries and dropping the old Sunday slot.
- Daily and weekly earnings, configurable allowances, and bin bonus breakdown remain available. PAYG/net pay are pending the official tax-table stage.

## Run and test

Serve over HTTP locally with `python3 -m http.server 4173`, then open `http://localhost:4173`. On iPhone, serve over HTTPS and open in Safari.

Run calculation tests using Node.js 18 or newer:

```sh
node --test tests/calculations.test.js
```

All payroll amounts are estimates. Tax treatment of allowances should be checked against payslips and current ATO rules.
