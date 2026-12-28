# 05 — Backup, Restore and Retention Specification

## 1. Backup goals
Protect all local app data and allow the user to restore it after accidental deletion, app reinstall or device migration, subject to the encryption-key recovery design.

## 2. Storage location
- Use Android Storage Access Framework (SAF); do not write directly to arbitrary filesystem paths.
- Ask the user to select a folder, preferably `Documents/ExpenseTracker/Backups`.
- Display the selected folder name and URI-derived display location in Settings.
- Request persistable read/write URI permission.
- The folder is outside the application's private data directory, so it can normally survive app uninstall. Actual availability depends on the document provider and user not deleting it.

## 3. File naming and retention
- Daily filename: `ExpenseTracker_Backup_YYYY-MM-DD.etb`
- Manual filename: `ExpenseTracker_Backup_YYYY-MM-DD_HHmmss.etb`
- Keep the latest 7 daily automatic backup files.
- Remove app-managed automatic backups older than 7 days.
- Manual backups should be retained until the user deletes them, unless the user explicitly chooses a retention policy for manual files.
- Never delete unrelated files.
- If multiple automatic backups occur on one day, keep the latest daily snapshot and safely remove older duplicate automatic files for that day.

## 4. Backup schedule
- Target time: 9:30 PM device local time every day.
- Use Android WorkManager, not a cron daemon.
- WorkManager execution is best-effort and may be delayed by Doze, battery optimization, device state or OEM restrictions.
- Schedule the next one-time work request for the next 9:30 PM and reschedule after execution; also run an overdue-backup check when the app opens.
- If the app has not been opened and Android delays the work, run as soon as permitted.
- Show “Scheduled for around 9:30 PM” rather than promising exact execution.

## 5. Backup content
Include:
- Format identifier and schema version.
- App version and creation timestamp/timezone.
- Categories and archived state.
- Main money and category ledger entries.
- Expenses, allocations, top-ups and removals.
- Friends, loans and repayments.
- Notes and settings.
- Optional attachment metadata and attachments if the product supports including their bytes.
- Integrity metadata.
- Never include secrets or Android Keystore private key material.

## 6. File format
Suggested `.etb` container:
1. Header: magic string, format version, encryption algorithm and KDF metadata.
2. Encrypted payload: UTF-8 JSON snapshot.
3. Authentication tag / integrity metadata.
Use authenticated encryption such as AES-GCM. Include a checksum only as an additional corruption check; authentication is required for tamper detection.

## 7. Encryption and portability
A device-bound Android Keystore key protects local backups but may make backups unrecoverable after uninstall or on another device. The project must implement one of:
- User-created backup passphrase with a strong password-based key derivation function and authenticated encryption; or
- A user-exportable recovery key with clear secure-storage instructions.
Preferred: passphrase-protected portable backups. Ask for passphrase during restore. Never store the passphrase in plaintext. Rate-limit or avoid repeated unsafe password attempts where possible.

## 8. Backup process
1. Acquire a consistent SQLite snapshot (transactional read or safe database checkpoint).
2. Serialize all required entities with schema version.
3. Validate internal references and balance invariants.
4. Encrypt payload and create authentication tag.
5. Write to a temporary file in the selected SAF folder.
6. Flush/close and verify the written file.
7. Publish final filename only after successful verification.
8. Update last-success status.
9. Apply retention to app-managed automatic backup files.
10. Clean abandoned temporary files created by this app.

If any step fails, preserve the previous valid backup and show an error.

## 9. Restore process
1. User selects `.etb` file through SAF.
2. Read header and validate supported format/version.
3. Ask for passphrase if required.
4. Decrypt and authenticate before touching the live database.
5. Parse JSON and validate schema, IDs, relationships, amount bounds and ledger invariants.
6. Show a preview: backup date, app/schema version, category count, transaction count, friend/loan count.
7. Ask explicit confirmation; clearly state that restore replaces current local app data.
8. Create a safety snapshot of current DB where possible, then restore into a staging DB.
9. Run integrity checks and reconcile balances.
10. Atomically switch to restored DB or use a tested transactional replacement strategy.
11. Rebuild indexes and derived values.
12. Report success and refresh UI.
13. On failure, retain the original database and report the reason.

## 10. Old-data cleanup and backup compaction
- Define cutoff as `now minus 1 calendar year`, with clear timezone behaviour.
- Do not delete unresolved loans or repayment records required to calculate outstanding receivables.
- Before purging old ledger rows, calculate and preserve an opening balance per account/category at the cutoff boundary.
- Keep compacted summary records sufficient to reconstruct current balances and historical totals at the supported granularity.
- After cleanup, generate a fresh full backup from the cleaned database.
- Remove old app-managed backups that still contain purged records, including daily files, after the user confirms permanent cleanup.
- If a pre-cleanup backup was created, label it clearly as containing old data and do not silently keep it in the normal backup set.
- Explain that deletion from the app's selected folder does not delete copies the user has moved elsewhere.

## 11. Settings help text
Suggested copy:
“Automatic backups are saved in the folder you selected, usually Documents/ExpenseTracker/Backups. The app keeps the latest 7 daily automatic backups. To restore, choose Restore Backup and select an `.etb` file. Keep your backup passphrase safe; without it, an encrypted backup cannot be restored.”

## 12. Required failure handling
- No folder selected.
- SAF permission revoked.
- Folder deleted or unavailable.
- Insufficient storage.
- Interrupted write.
- Corrupt file.
- Wrong passphrase.
- Unsupported future schema version.
- Database locked or busy.
- App process killed during backup or restore.
- Retention deletion failure.
- Device reboot / timezone change / daylight-saving transition.
