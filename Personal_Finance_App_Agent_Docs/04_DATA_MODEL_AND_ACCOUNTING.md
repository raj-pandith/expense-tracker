# 04 — Data Model and Accounting Rules

## 1. Currency
Store all values as integer paise (`amount_paise`). Example: ₹125.50 = 12550. Never use floating-point for money. Format to INR only at the UI boundary.

## 2. Core tables (suggested)

### `categories`
- `id` (UUID/text primary key)
- `name`
- `colour` / `icon` (optional)
- `is_archived`
- `created_at`, `updated_at`

### `ledger_entries`
The authoritative financial history.
- `id`
- `entry_type`: `MONEY_ADDED`, `MONEY_REMOVED`, `CATEGORY_ALLOCATED`, `CATEGORY_RETURNED`, `CATEGORY_TOP_UP`, `EXPENSE`, `FRIEND_LOAN`, `FRIEND_REPAYMENT`, `CORRECTION`
- `amount_paise` (positive magnitude)
- `occurred_at`
- `category_id` (nullable)
- `friend_id` (nullable)
- `related_entry_id` (nullable)
- `title`, `note`
- `created_at`, `updated_at`
- `is_reversed` / reversal reference, as appropriate

### `friends`
- `id`
- `display_name`
- `phone` (optional)
- `note` (optional)
- timestamps

### `loans`
- `id`
- `friend_id`
- `principal_paise`
- `lent_at`
- `due_at` (optional)
- `note`
- `status` derived from repayments and due date

### `loan_repayments`
- `id`
- `loan_id`
- `amount_paise`
- `paid_at`
- `note`

### `app_settings`
- currency code (default INR)
- backup directory URI / permission metadata
- preferred backup time (default 21:30 local)
- retention days (default 7)
- last backup status and timestamp
- UI floating action dock position

### Optional tables
- `attachments` for local file URI and metadata
- `monthly_snapshots` only if needed for historical summaries; snapshots must be reproducible and reconcile to ledger entries.

## 3. Balance definitions
- **Main money:** cumulative money added + category returns + friend repayments + other defined cash inflows − money removed − category allocations − expenses paid directly from main money − friend loans.
- **Category balance:** allocations + top-ups − expenses − transfers back to main.
- **Total available cash:** main money + sum of active category balances.
- **Outstanding friend receivable:** sum of loans − sum of repayments.
- **Total net position (simple app view):** total available cash + outstanding receivables. Clearly label this separately from cash available.

## 4. Important event rules
- Adding money increases main money.
- Allocating ₹X from main to a category decreases main by X and increases category by X. Total available cash does not change.
- Returning money from a category increases main and decreases category. Total available cash does not change.
- Expense from category decreases category and total available cash by X.
- Friend loan decreases main money by X and increases receivable by X. Cash falls; receivable rises.
- Friend repayment increases main money by X and reduces receivable by X.
- Removing money decreases main money and total available cash.
- A category top-up is the same transfer as allocation, with a distinct event label for history if desired.

## 5. Monthly metrics
For selected calendar month:
- `added_this_month` = sum of `MONEY_ADDED` entries dated in month.
- `spent_this_month` = sum of `EXPENSE` entries dated in month.
- `remaining_available` = current total available cash at the time of viewing. If historical months are viewed, calculate month-end balance from ledger, not today's balance.
- `saved_this_month` = net new cash retained from user contributions in that month, based on the defined savings policy. A simple MVP formula is `money_added - expenses - money_removed` for that month, excluding internal category transfers and friend-loan principal. Show negative values if the user spent more than they added in that month, rather than silently clamping to zero.
- **Cumulative saved** = sum of monthly saved values under the same policy.
- Friend repayments should be treated as recovery of a receivable, not new earned income. They increase cash but do not count as savings generated from new contributions.
- Friend loans are excluded from consumption spending but shown separately as money lent.

### Example
November:
- Money added: ₹20,000
- Expenses: ₹15,000
- Money removed: ₹0
- Saved this month: ₹5,000
Category transfers do not change this result.

## 6. Accounting clarification
The above monthly formula is a transparent MVP policy, but it is not identical to a full accounting definition of savings in every situation. If the user carries old savings into a new month, current cash balance and monthly saving are different metrics. UI must label them separately. Historical monthly metrics must be based on event dates.

## 7. Validation invariants
- All amounts > 0.
- No negative main/category balances unless overdraft is explicitly introduced in a future version.
- Loan repayments cannot exceed outstanding loan balance.
- Category expenses cannot exceed category balance.
- Category deletion cannot orphan ledger history.
- Every transfer has equal debit and credit legs.
- Reconciliation: main + category balances must equal net cash represented by the ledger.
- Rebuild and compare derived balances in tests after random sequences of operations.
