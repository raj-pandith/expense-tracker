# Personal Finance & Expense Tracker — Project Documentation

## Purpose
This documentation is the source of truth for an offline-first, Android-first personal finance application. It is written for a multi-agent AI software-development workflow.

## Product principles
1. **Offline-first:** all core features work without internet.
2. **Local ownership:** user data is stored on the device; no account, backend, or cloud is required.
3. **Reliable money accounting:** every balance change is traceable to a transaction or transfer.
4. **Safe restore:** never overwrite existing data until a backup has passed validation.
5. **Explicit user control:** destructive cleanup and restore require confirmation.
6. **Accessible, simple UI:** clear amounts, readable charts, no unnecessary complexity.

## Technology baseline
- Android-first mobile app
- React Native + Expo + TypeScript
- SQLite with Drizzle ORM
- Kotlin native module / Android WorkManager for scheduled backup execution
- Android Storage Access Framework (SAF) for user-selected Documents backup directory
- Versioned JSON snapshot, encrypted and integrity-checked
- No remote API, backend, cloud storage, authentication server, or analytics SDK

## Documents
| File | Purpose |
|---|---|
| `01_PRODUCT_REQUIREMENTS.md` | Product scope, features, business rules and user stories |
| `02_UX_AND_SCREEN_SPEC.md` | Navigation, screens, UI behaviour and interactions |
| `03_TECHNICAL_ARCHITECTURE.md` | Architecture, modules, libraries and platform constraints |
| `04_DATA_MODEL_AND_ACCOUNTING.md` | Database entities, ledger rules, balance formulas and examples |
| `05_BACKUP_RESTORE_AND_RETENTION.md` | Scheduled/manual backup, restore, encryption, retention and cleanup |
| `06_AGENT_WORKFLOW_AND_RULES.md` | Roles, agent boundaries, instructions and integration process |
| `07_IMPLEMENTATION_ROADMAP.md` | Milestones, task breakdown and dependencies |
| `08_TEST_PLAN_AND_ACCEPTANCE.md` | Test cases, acceptance criteria and release gates |
| `09_DECISIONS_AND_OPEN_QUESTIONS.md` | Architecture decisions and items that must be resolved |

## Recommended agent execution order
1. Product/requirements agent reads all documents and reports ambiguities.
2. Architecture agent reviews the design and creates the app skeleton.
3. Database/accounting agent implements schema, migrations and unit-tested ledger services.
4. UI agent builds navigation and screens against typed mock/repository interfaces.
5. Backup agent implements SAF, encryption, WorkManager, restore and retention.
6. Integration agent connects UI to domain/repository services.
7. QA agent runs tests from `08_TEST_PLAN_AND_ACCEPTANCE.md`.
8. Reviewer agent checks money correctness, data-loss risks, accessibility and Android lifecycle behaviour.

## Non-negotiable engineering rules
- Store money as integer minor units (paise), never floating-point.
- Do not mutate historical expense records to make balances appear correct; use reversal/correction entries.
- Category allocation is a transfer, not an expense.
- Lending money to a friend is a cash outflow and a receivable, not ordinary consumption.
- Repayment reduces the receivable; do not count it as new income.
- Backups must be versioned, validated, encrypted and integrity-checked.
- A restore must be atomic: either the complete restore succeeds or the previous database remains intact.
- Do not silently delete user data.
- WorkManager timing is best-effort; never promise exact 9:30 PM execution.
