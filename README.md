# Timesheet & Pay Calculator

An offline-first, iPhone-oriented weekly timesheet and pay calculator.

## Stage 4 update

- PAYG withholding uses the 2026–27 weekly CSV (`weekly-tax-table-2026-27.csv`) as the source of lookup amounts for both tax-free-threshold selections.
- Net pay is shown in the Pay Summary and Last Week screens.
- HELP/VET study-loan withholding requires a verified official Schedule 8 source and is not enabled by this stage.
- The CSV is loaded directly by the app; the calculation module does not substitute a separate formula when a CSV lookup is missing.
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

All payroll amounts are estimates. Check withholding against payslips and current ATO guidance.
