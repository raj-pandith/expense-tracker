# 07 — Implementation Roadmap

## Phase 0 — Repository and design foundation
- [ ] Inspect repository and existing Expo/React Native setup.
- [ ] Confirm supported Android versions and Expo SDK.
- [ ] Configure TypeScript strict mode, lint, formatting and test runner.
- [ ] Add navigation, theme, reusable form controls and currency formatting.
- [ ] Add root `AGENTS.md` and keep these documents under `/docs`.

**Exit:** app boots on Android development build; CI/local checks work.

## Phase 1 — Database and accounting core
- [ ] Create SQLite schema and migrations.
- [ ] Implement repositories and transactional ledger service.
- [ ] Implement main money add/remove.
- [ ] Implement category create/archive/allocation/return/top-up.
- [ ] Implement expense create/edit/reversal.
- [ ] Implement balance reconciliation.
- [ ] Add extensive unit/integration tests.

**Exit:** accounting tests pass; UI not required.

## Phase 2 — Core UI
- [ ] Build app shell, sidebar and navigation.
- [ ] Build Home calendar/month summary.
- [ ] Build Add Money and Add Expense forms.
- [ ] Build category list and category details.
- [ ] Build transaction history and filters.
- [ ] Implement draggable/dockable floating actions.
- [ ] Connect screens to domain services.

**Exit:** user can add money, allocate categories and record expenses offline.

## Phase 3 — Friend lending and savings
- [ ] Friend management.
- [ ] Loan creation and repayment.
- [ ] Outstanding and overdue calculations.
- [ ] Monthly and cumulative savings calculations.
- [ ] Home lending and savings sections.
- [ ] Tests for partial repayment and month boundaries.

**Exit:** lending and savings reconcile with cash balances.

## Phase 4 — Reports
- [ ] Today's expense list and totals.
- [ ] Monthly transaction details.
- [ ] Date/category filters.
- [ ] Offline PDF generation and share/save flow.
- [ ] Verify PDF totals against database query totals.

**Exit:** reports can be generated without internet.

## Phase 5 — Backup and restore
- [ ] SAF folder picker and persistable permission.
- [ ] Backup schema and versioning.
- [ ] Encryption and portable recovery/passphrase design.
- [ ] Manual backup.
- [ ] Restore preview and validation.
- [ ] Staging restore and rollback.
- [ ] WorkManager schedule around 9:30 PM.
- [ ] Seven-day automatic retention.
- [ ] Settings status and help text.
- [ ] Tests for corruption, wrong password, interrupted write and permission loss.

**Exit:** verified backup can restore complete data without corruption.

## Phase 6 — Outdated data and cleanup
- [ ] Identify records older than one year.
- [ ] Preserve opening balances and unresolved receivables.
- [ ] Preview affected records and estimated storage.
- [ ] Implement confirmed cleanup.
- [ ] Rebuild fresh backup and purge stale app-managed backup files.
- [ ] Verify balances before and after cleanup.

**Exit:** cleanup does not change current balances or unresolved loan amounts.

## Phase 7 — Hardening and release
- [ ] Accessibility review.
- [ ] Device/reboot/low-storage testing.
- [ ] Performance testing with large transaction history.
- [ ] Privacy/security review.
- [ ] App icon, onboarding and store-ready copy.
- [ ] Release build and signed APK/AAB validation.

## Parallel work guidance
After Phase 0, UI scaffolding and database core can proceed in parallel if interfaces are agreed. Backup work can begin after schema/export contracts are stable. Do not parallelize competing edits to the same schema or accounting service.
