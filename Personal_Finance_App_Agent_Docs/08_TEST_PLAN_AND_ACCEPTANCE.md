# 08 — Test Plan and Acceptance Criteria

## 1. Accounting tests
1. Add ₹20,000: main money increases by ₹20,000.
2. Allocate ₹5,000 to Food: main decreases by ₹5,000, Food increases by ₹5,000, total cash unchanged.
3. Spend ₹1,000 from Food: Food and total cash decrease by ₹1,000.
4. Return ₹500 from Food to main: total cash unchanged.
5. Reject expense greater than category balance.
6. Reject category allocation greater than main balance.
7. Reject zero, negative, malformed and overflow amounts.
8. Verify paise precision (₹10.25 remains exact).
9. Edit/delete an expense through auditable correction/reversal.
10. Reconcile balances after randomized transaction sequences.

## 2. Monthly summary tests
- Month boundary at local midnight.
- Leap year and month-end dates.
- Previous month navigation.
- Added, spent, saved and remaining values.
- Historical month-end balance must not show today's balance.
- Empty month.
- Negative monthly savings when spending exceeds additions.
- Category transfers do not count as expenses or savings changes.

## 3. Friend lending tests
- Create loan.
- Partial repayment.
- Full repayment.
- Reject repayment above outstanding.
- Overdue status after due date.
- Outstanding amount is excluded from cash balance but included in receivables.
- Repayment increases cash and reduces receivable without being counted as new income.

## 4. Backup tests
- Manual backup creates readable, valid `.etb`.
- Automatic backup is scheduled around 9:30 PM and reports best-effort timing.
- Retention keeps latest 7 automatic daily backups.
- Manual backups are not deleted by automatic retention.
- Backup includes all categories, transactions, friends, loans, repayments and settings.
- Wrong passphrase fails without changing current data.
- Corrupt file fails without changing current data.
- Unsupported schema version is handled safely.
- Interrupted write leaves previous valid backup intact.
- Revoked SAF permission produces actionable error.
- Restore preview counts match restored records.
- Restore is atomic; failure leaves original database usable.
- App restart/reboot reschedules or recovers pending backup work.
- Timezone change and daylight-saving behaviour are handled.
- Backup folder display location is accurate.

## 5. Cleanup tests
- Correct one-year cutoff.
- Unresolved loans are retained or summarized safely.
- Opening balances preserve current category/main balances.
- Cleanup requires confirmation.
- Cleanup removes stale app-managed backup files that contain purged data.
- Newly generated backup excludes purged records.
- Cleanup failure does not leave partial database state.
- Report shows number of records removed and space estimate/result.

## 6. UI and accessibility tests
- Add Money and Add Expense actions reachable with one hand.
- Floating actions can be moved/docked and do not overlap navigation or forms.
- Category progress thresholds at 49.99%, 50%, 69.99%, 70% and over 100% (if historical data causes it).
- Colour is not the only status indicator; include text/accessible label.
- Screen reader labels and scalable text.
- Empty/loading/error states.
- Keyboard does not obscure form actions.
- PDF can be saved/shared offline.

## 7. Release gates
- No known critical/high-severity data-loss or accounting defects.
- All accounting and backup integration tests pass.
- Restore rollback test passes.
- No floating-point money fields.
- No network dependency for core features.
- Privacy review confirms financial data is not logged or sent remotely.
