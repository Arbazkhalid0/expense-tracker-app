# My Khata 3.1.0 — Upgrade Notes

## Changes made

- Fixed the Top Spending Category action to use the `{ category, amount }` result shape returned by `FinanceCore.categoryTotals()`.
- Added per-Khata storage namespaces for expenses, budgets, and categories.
- Added a one-time migration of legacy global storage into the first active Khata only. The migration marker is global so old shared data is not copied into every Khata.
- Delayed app boot until the Core Khata context is ready, avoiding early reads against a temporary default namespace.
- Reworked legacy transaction synchronization to update/insert by legacy ID and remove only records owned by the legacy expense interface. Other transaction types are not wholesale deleted.
- Added storage write rollback for partial localStorage writes.
- Added CSV formula-injection neutralization for exported user-controlled cells.
- Added rollback/error handling for transaction deletion, budget/category saves, backup restore, and clear-data actions.
- Corrected the rolling 7-day filter to use local calendar dates and exclude future dates.
- Changed the Highest Expense analytics metric to use the current month, matching the monthly analytics context.
- Updated the app version to 3.1.0.
- Added a Node built-in regression test for category totals and Khata storage isolation.

## Verification performed

- All JavaScript files pass `node --check`.
- HTML script references resolve to existing project files.
- HTML IDs were checked for duplicates.
- `node tests/regression.test.js` passes.

## Important limitations

- This is a client-side/local-storage application. Local storage is not encrypted, and a browser-only app cannot provide secure multi-device authentication or cloud synchronization without a trusted backend.
- No browser automation framework or real backend credentials were included in the supplied project, so end-to-end browser, multi-device, and live authentication tests were not possible here.
- The legacy global data migration assigns existing old-format data to the first active Khata opened after upgrade. Review the imported records before using multiple Khatas.
