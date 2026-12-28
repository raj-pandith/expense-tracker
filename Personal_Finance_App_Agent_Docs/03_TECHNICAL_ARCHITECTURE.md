# 03 — Technical Architecture

## 1. Architecture overview
Use a local, layered architecture:

`Screens (React Native) → View models/hooks → Domain services → Repositories → SQLite`

Platform-specific backup operations:

`Backup UI → Backup service interface → Kotlin native module → Android SAF + WorkManager`

No backend or cloud service is part of this design.

## 2. Technology
- React Native + Expo + TypeScript.
- Use an Expo development build / prebuild workflow because WorkManager and SAF require native Android integration.
- SQLite database.
- Drizzle ORM for typed schema and migrations.
- Kotlin native module for Android-only backup folder access and WorkManager scheduling.
- Android Storage Access Framework (SAF) document tree permissions.
- PDF generation using a maintained React Native-compatible local PDF library.
- Secure key storage using Android Keystore through a maintained native module.
- Unit tests for domain services; integration tests for SQLite; UI tests for critical journeys.

Do not assume Expo Go can run the native backup features. Use a development build.

## 3. Suggested folder structure
```text
src/
  app/                    # navigation and app providers
  components/             # reusable UI
  features/
    home/
    money/
    categories/
    expenses/
    friends/
    reports/
    settings/
    outdated-data/
  domain/
    entities/
    services/
    calculations/
    validation/
  data/
    db/
      schema/
      migrations/
      client.ts
    repositories/
  platform/
    backup/
    pdf/
    secure-storage/
  hooks/
  theme/
  utils/
android/
  app/src/main/java/.../backup/
    BackupModule.kt
    BackupWorker.kt
    BackupScheduler.kt
tests/
  unit/
  integration/
  e2e/
```

## 4. Module responsibilities
- UI: render state, collect input, invoke application use cases.
- Domain: money rules, category allocation, expense, loan and savings calculations.
- Repository: transactional database access; no UI-specific logic.
- Backup service: export/import snapshot, validation, encryption, retention.
- Native scheduler: schedule/cancel unique periodic or one-time WorkManager work; report results to JS.
- PDF service: build report from repository query results.

## 5. Database and transactions
- SQLite is the source of truth.
- Use integer paise for every amount.
- Enable foreign keys.
- Use explicit migrations.
- For operations that affect multiple records, use a single SQLite transaction.
- Use an append-only financial event/ledger approach for auditable changes, with derived balance queries or maintained balances that can be reconciled against ledger totals.
- Do not store calculated values as independent truth unless they can be rebuilt.

## 6. Backup architecture
- User chooses a directory via SAF; store persistable URI permission.
- Backup Worker runs around 9:30 PM local time, best effort.
- WorkManager is not a precise cron scheduler. Use a calculated one-time work request for the next target time and reschedule after execution, plus app-open overdue check. Respect Android battery and background restrictions.
- Each backup is written to a temporary document, flushed, validated, then renamed/replaced where supported.
- Retention removes only files created and tracked by this app.
- Manual backup can run immediately.
- Restore validates format, version, checksum/authentication tag and encrypted payload before opening a database transaction.
- Prefer staging database then atomic swap; if platform constraints prevent atomic file replacement, use a tested transactional restore strategy.

## 7. Security and privacy
- No remote telemetry containing financial values.
- Encrypt backup using authenticated encryption (e.g. AES-GCM) with a key protected by Android Keystore.
- Document key portability: a backup encrypted with a device-bound key may not restore after uninstall/device change. To support portable restore, design a user-controlled passphrase-based backup encryption mode or export a recovery key. Do not claim cross-device portability unless the key recovery design is implemented and tested.
- Do not store passphrases in plaintext.
- Never log backup contents, personal names, phone numbers or transaction details.
- Validate imported data against schema and business invariants.

## 8. Performance and reliability
- Paginate long transaction lists.
- Index transaction date, category ID, friend ID and ledger type.
- Avoid loading all years of transactions into the home screen.
- Use database aggregates for month totals.
- Handle interrupted backup writes and clean abandoned temporary files.
- Provide clear error states for unavailable SAF documents, revoked URI permissions and low storage.
