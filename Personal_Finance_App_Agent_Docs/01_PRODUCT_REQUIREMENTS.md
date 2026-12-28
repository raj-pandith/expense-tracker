# 01 — Product Requirements Document (PRD)

## 1. Product overview
An offline-first personal finance app that helps one user manage available money, allocate budgets into categories, record expenses, track money lent to friends, review monthly savings and protect data with local backups.

## 2. Goals
- Know total available money and monthly spending at a glance.
- Allocate money to categories such as Food, Travel, Shopping and Bills.
- Record expenses with category, amount, date, note and optional attachment.
- Track money lent to friends and repayments.
- View monthly summaries and historical reports.
- Track cumulative savings across months.
- Back up and restore all app data without a cloud account.
- Review and selectively delete old records to reclaim device storage.

## 3. Out of scope
- Bank account connectivity or automatic bank transaction import.
- UPI/payment execution.
- Multi-user or family synchronization.
- Cloud sync, web dashboard or server-side account.
- Investment advice, tax filing or credit scoring.
- Automatic categorization using a remote AI service.

## 4. Core concepts and definitions
- **Main money / unallocated balance:** money available but not currently assigned to a category.
- **Category allocation:** moving funds from main money into a category envelope. This is not spending.
- **Category balance:** amount allocated to a category, plus top-ups, less expenses and transfers out.
- **Expense:** money actually spent; reduces available funds and the selected category balance.
- **Friend lending:** money given to a friend that is expected to be returned. It reduces cash available and creates an outstanding receivable.
- **Savings:** net unspent funds retained from the user's own contributions over time. Transfers between main money and categories do not affect savings.
- **Monthly added amount:** money newly added by the user during the selected calendar month. Carry-forward balances are not new additions.

## 5. Functional requirements

### FR-01 — Main money
- Display current main/unallocated balance.
- Allow the user to add money with amount, date and optional note/source.
- Allow the user to remove money only when sufficient unallocated funds exist, and require a reason.
- Show a history of additions and removals.
- Do not allow negative balances.

### FR-02 — Categories and allocation
- Create, edit, archive and delete categories.
- Creating a category asks for category name, optional colour/icon and initial allocation amount.
- Initial allocation is deducted from main money and credited to the category.
- Add money to a category by transferring from main money.
- Move money from a category back to main money.
- Category deletion is blocked while it has a non-zero balance or unresolved history; user must transfer the balance or archive it.
- Show allocated, spent and remaining amount for each category.

### FR-03 — Expense entry
- Floating Add Expense action opens an expense form.
- Required fields: amount, category, date/time.
- Optional fields: title/description, merchant/place, notes and attachment.
- Validate amount > 0 and category balance >= expense amount.
- Saving an expense immediately updates category balance, total spending and monthly summaries.
- Support edit/delete through a correction/reversal flow so the audit trail is preserved.
- Provide a clear confirmation and undo opportunity for accidental entry where feasible.

### FR-04 — Calendar and monthly overview
- Calendar defaults to the current month; user can move to previous/next months.
- Mark a date green when no expense was recorded on that date. Do not use green to imply a day had no income or no financial activity.
- Tapping a date shows that date's expense summary and entries.
- Below the calendar show:
  - Total money added in selected month
  - Total spent in selected month
  - Remaining available money
  - Saved amount for selected month
  - Spending details link
- Spending details opens a dedicated monthly transaction list with filters and PDF export.
- Clearly distinguish month flow values from current lifetime balances.

### FR-05 — Category overview
- Display all active categories with allocated amount, spent amount and current balance.
- Progress bar = spent / allocated.
- Colour thresholds:
  - Green: below 50%
  - Yellow: 50% to below 70%
  - Red: 70% or above
- A category at exactly 50% is yellow; exactly 70% is red.
- Tapping a category opens its transaction history and balance details.
- Avoid division by zero; an unallocated/zero-allocation category must show a neutral empty state.

### FR-06 — Friend lending
- Add a friend/contact with display name and optional phone number.
- Record money lent: friend, amount, date, due date (optional), note.
- Show total outstanding amount and per-friend outstanding balance.
- Record partial or full repayment.
- Show status: Pending, Partially repaid, Repaid, Overdue (when due date has passed and balance remains).
- Lending must reduce available cash. Repayment increases available cash and reduces receivable.
- Do not treat lending as a normal category expense or treat repayment as income.
- Support reminders as an optional later enhancement; no automatic messaging in MVP.

### FR-07 — Today spending and reports
- Show today's expense list, sorted newest first.
- Show today's total spent.
- Provide a report action for a selected date range/month.
- PDF report includes totals, categories, individual entries, generated date and currency.
- PDF generation must work offline.

### FR-08 — Savings
- Show monthly saved amount and cumulative saved amount across months.
- Example: user adds ₹20,000 in November and spends ₹15,000; November net saving is ₹5,000.
- Category allocations are internal transfers and do not count as spending.
- Friend loans are tracked separately as receivables and must not inflate consumption spending.
- Savings must be calculated from ledger data, not manually incremented counters.
- Define and display the treatment of repayments and withdrawals consistently; see accounting specification.

### FR-09 — Backup settings
- Allow user to select a backup folder using Android SAF, preferably Documents/ExpenseTracker/Backups.
- Show the selected folder/location and explain how to use the files.
- Manual Download Backup creates a complete, portable backup file.
- Manual Upload Backup asks the user to select a valid backup and restores the user's data after confirmation.
- Schedule daily backup around 9:30 PM using WorkManager.
- Retain the most recent 7 daily backup files; remove app-managed backups older than 7 days.
- If backup folder permission is revoked or storage is unavailable, show a clear status and retry on a later run.
- Never delete unrelated files in the selected folder.
- A backup should include all user data: categories, transactions, allocations, friends, loans, repayments, settings and schema/version metadata.

### FR-10 — Old data / storage management
- Provide an Outdated Data screen listing records older than the configured one-year cutoff.
- Let the user inspect the date range and estimated storage before deletion.
- Provide a one-action cleanup after explicit confirmation.
- Cleanup must remove eligible old records from the live database and compact/rebuild the backup snapshot so old entries are no longer included in the newly generated backup.
- Keep the latest backup files consistent with the cleanup policy; do not leave stale backups containing data the user explicitly chose to purge.
- Do not delete records merely because they are old if they are needed to preserve current balances or unresolved loans.
- Preserve opening balances or create a verified archive/summary before deleting historical ledger rows.
- Warn that cleanup is destructive and cannot be undone unless a pre-cleanup backup is retained.
- User can choose to create a backup before cleanup; explain that this backup will contain the old data and should be deleted if the goal is permanent purge.

## 6. Navigation
Bottom/primary navigation can include Home, Transactions, Friends and Settings. A side drawer/sidebar provides Settings and Outdated Data. The exact navigation layout is in the UX specification.

## 7. Non-functional requirements
- Offline operation for all core features.
- App launch and local database reads should remain responsive on typical Android devices.
- Use database transactions for every multi-record balance change.
- Encrypt backup files; use platform secure storage for key material.
- No personal financial data in logs or crash reports.
- Accessibility: screen-reader labels, scalable text, sufficient contrast and touch targets.
- Handle app process death, device restart, low storage and permission revocation.
- Exported PDF and backup files must be user-accessible through Android document providers.

## 8. MVP release criteria
The app is MVP-ready only when main money, categories, expenses, monthly summary, friend lending, savings calculations, manual backup/restore and tests for data integrity all pass.
