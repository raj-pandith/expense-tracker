# 02 — UX and Screen Specification

## 1. App shell
- Android-first, responsive portrait layout.
- Home screen with a top app bar, month selector and scrollable sections.
- Side drawer accessible from the app bar.
- Floating actions for Add Money and Add Expense.
- Floating actions may be dragged and docked to either screen edge. Persist their last docked edge/position. Keep them inside safe areas and do not cover important controls.
- Provide accessible alternatives to drag gestures (e.g. long-press then choose left/right dock).

## 2. Home screen

### Top app bar
- Top-left text: **Spent this month** and the selected month's total expense amount.
- Include navigation/menu access and month context.
- If a non-current month is selected, label the amount as selected-month spending, not current-month spending.

### Section 1 — Calendar and monthly summary
- Month navigation: previous, current/today and next.
- Calendar cells:
  - Green mark/dot for dates with zero recorded expenses.
  - Neutral/default for dates with expenses; optional amount indicator.
  - Selected date has a visible selection state.
  - Future dates should not be marked as no-spend days.
- Below calendar, four summary values:
  - Added this month
  - Spent this month
  - Remaining available
  - Saved this month
- “Spent details” opens Monthly Spending screen.

### Monthly Spending screen
- List expenses for selected month, newest first by default.
- Filters: category, date range and text search.
- Summary total and count.
- Export PDF action.
- Empty state when no expenses exist.

### Section 2 — Category budgets
- Each category row/card displays name, spent/allocated, remaining and progress bar.
- Progress colour rules: green <50%; yellow >=50% and <70%; red >=70%.
- Tapping a category opens Category Details.
- Category Details shows balance, allocation history, expense list, top-ups and transfers.

### Section 3 — Friends / money lent
- Show total outstanding receivable.
- Friend cards show name, outstanding amount, original lent amount and repayment status.
- Add lending action.
- Friend Details shows all loans and repayments.
- Record repayment action supports partial/full payment.

### Section 4 — Today's spending
- Show today's total and recent entries.
- Each entry: title/category, time, amount.
- “Generate report” opens report preview/date range selection and PDF export.

### Section 5 — Total savings
- Display cumulative savings across months.
- Provide month-by-month breakdown and explain calculation.
- Do not add category allocations to savings.
- Include a small chart only if it remains readable and accessible.

## 3. Floating actions
- **+ Money:** opens Add Money form.
- **+ Expense:** opens Add Expense form.
- Forms should be keyboard-aware, validate inline and show currency as INR (₹).
- Add Money fields: amount, date, source/note.
- Add Expense fields: amount, category, date/time, title, merchant/place, note, optional attachment.
- Prevent duplicate submission while saving.

## 4. Sidebar / drawer
Items:
- Home
- Transactions / Reports
- Friends
- Settings
- Outdated Data

### Settings screen
- Backup folder location and permission status.
- Download Backup.
- Upload Backup / Restore.
- Last successful backup timestamp.
- Next scheduled backup estimate and status.
- Backup retention explanation: latest 7 daily files.
- Help text: how to choose Documents/ExpenseTracker/Backups and how to restore.
- Show warnings when folder permission is missing.

### Outdated Data screen
- Explain cutoff: records older than one year.
- Show eligible record counts and estimated space.
- Show unresolved loans or records that cannot safely be deleted.
- “Review old data” list with date, type and amount.
- “Clear old data” action with explicit confirmation and optional pre-cleanup backup.
- Show completion summary and updated backup status.

## 5. Important UX states
- First launch / no data.
- No categories.
- No expenses in selected month.
- No friends / no loans.
- Backup folder not selected.
- Backup permission revoked.
- Backup in progress / success / failure.
- Invalid or unsupported backup file.
- Restore confirmation showing backup date and data summary.
- Restore failure with existing data preserved.
- Low device storage.
- No network (normal state; core app remains usable).
- Old-data cleanup blocked by unresolved loans or missing opening-balance reconciliation.

## 6. Copy and terminology
Use plain terms: “Main money”, “Allocated”, “Spent”, “Remaining”, “Money lent”, “Pending repayment”, “Saved”.
Avoid implying that allocated money has been spent.
Use “Restore backup” rather than “Upload” alone where it improves clarity.
