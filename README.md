# Timesheet & Pay Calculator

An offline-first, iPhone-oriented weekly timesheet and pay calculator.

## Stage 4 update

- PAYG withholding is available using the staged 2026–27 weekly tax module.
- Net pay is shown in the Pay Summary and Last Week screens.
- HELP/VET study-loan withholding requires a verified official Schedule 8 source and is not enabled by this stage.
- The source CSV is third-party-generated and clearly identified in the app and module metadata.
- New financial years should replace the tax module and CSV together, increase the service-worker cache version, and add test cases.

## Run and test

Serve locally:

```sh
python3 -m http.server 4173
```

Open `http://localhost:4173`.

Run tests:

```sh
node --test tests/calculations.test.js tests/tax-table.test.js
```

All payroll amounts are estimates. Confirm allowance treatment and PAYG withholding against payslips and current ATO guidance.
