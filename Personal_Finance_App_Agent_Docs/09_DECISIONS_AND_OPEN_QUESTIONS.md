# 09 — Architecture Decisions and Open Questions

## Accepted decisions
| ID | Decision | Reason |
|---|---|---|
| ADR-001 | Android-first, offline-first | Core use must work without internet |
| ADR-002 | React Native + Expo development build + TypeScript | Shared UI productivity with native Android integration |
| ADR-003 | SQLite + Drizzle ORM | Local relational persistence and typed schema |
| ADR-004 | No backend, account or cloud dependency | User data remains local |
| ADR-005 | Android SAF for backup folder | User-selected Documents location and access outside app sandbox |
| ADR-006 | WorkManager for scheduled backups | Android-supported deferrable background work |
| ADR-007 | Integer paise for money | Avoid floating-point rounding errors |
| ADR-008 | Ledger-based accounting | Auditable and reconcilable balance changes |
| ADR-009 | Versioned encrypted JSON snapshot | Portable, inspectable schema with protected contents |
| ADR-010 | Seven-day automatic backup retention | Keep recent recovery points without unlimited storage |

## Resolved decisions
1. **Backup passphrase UX (Q1):** User-created passphrase on first backup, stored securely in Android Keystore so background WorkManager (~9:30 PM) backups can encrypt automatically, and required when restoring on a new device.
2. **Device migration (Q2):** Supported in MVP via portable encrypted backup format unlocked by the user's passphrase.
3. **Savings policy (Q3):** `monthly saved = actual money additions − actual expenses − withdrawals`. Category transfers never affect monthly or lifetime savings. Friend loans are recorded as receivables (not expenses), and repayments reduce outstanding receivables (not new income). Carry-forward savings are never counted twice.
4. **Direct spending from main money (Q4):** Allowed directly from Main Money without requiring a category (`categoryId = null`).
5. **Money lent source (Q5):** Funded only from Main Money for MVP.
6. **Old-data retention (Q6):** Keep monthly summaries and opening balances when detailed entries older than 1 year are cleaned up.
7. **Attachments in backup (Q7):** Automatic backups exclude attachments (lightweight JSON); manual "Full Backup" includes attachments in an encrypted archive/bundle.
8. **Manual backup retention (Q8):** Manual backups are retained until the user deletes them; automatic backups retain 7 days.
9. **Currency (Q9):** INR (`₹`) only for MVP.
10. **Floating action drag behaviour (Q10):** Dock to left/right edges only, with positions remembered separately for each floating action button.
11. **Negative balance / overdraft policy:** Strictly prevent negative balances — block expenses, category transfers, or friend loans that exceed the available Main Money or Category balance.

## Important platform limitation
Android WorkManager does not guarantee execution at an exact wall-clock time. The UI and documentation must describe the backup as scheduled for around 9:30 PM, with execution subject to Android background scheduling.
