# 06 — AI Agent Workflow and Engineering Rules

## 1. Agent roles

### Product / Requirements Agent
- Read the complete documentation.
- Identify contradictions and unresolved decisions.
- Produce user stories and acceptance criteria.
- Do not invent features beyond scope.

### Architecture Agent
- Establish Expo development-build setup and native Android integration.
- Define module boundaries, navigation and dependency versions.
- Produce architecture notes before large implementation changes.
- Do not add backend or cloud services.

### Database and Accounting Agent
- Implement schema, migrations, repositories and domain services.
- Own balance formulas and ledger invariants.
- Write unit and integration tests before UI integration.
- Store amounts as integer paise only.

### UI Agent
- Implement screens from `02_UX_AND_SCREEN_SPEC.md`.
- Use typed interfaces and repository hooks; do not bypass domain services.
- Keep visual states accessible and consistent.
- Do not calculate money balances independently in components.

### Backup Agent
- Implement SAF directory selection, native WorkManager scheduling, encrypted snapshot, restore and retention.
- Test process death, invalid files, permission loss and rollback.
- Do not claim exact-time execution.
- Never overwrite a valid backup until the new one is verified.

### QA Agent
- Convert `08_TEST_PLAN_AND_ACCEPTANCE.md` into automated and manual tests.
- Test accounting edge cases and backup data-loss scenarios.
- Report reproducible steps and severity.

### Reviewer / Security Agent
- Review every PR for data loss, money correctness, privacy, unsafe permissions and architecture drift.
- Reject floating-point money, silent destructive actions and cloud/backend dependencies.

## 2. Global instructions for every agent
- Read `README.md` and relevant specification files before coding.
- Inspect the existing repository before modifying it.
- Do not overwrite or delete user work without explicit instruction.
- Do not fabricate test results. Run tests and report exact commands/results.
- Keep changes small and scoped.
- Use TypeScript strict mode.
- Add tests for every financial calculation and destructive workflow.
- Update documentation when behaviour or architecture changes.
- Never add a server, login, cloud database or analytics service.
- Ask for clarification only when a decision blocks safe implementation; otherwise follow documented defaults and record assumptions.

## 3. Coordination protocol
- Use shared task IDs, e.g. DB-01, UI-02, BK-03.
- Each agent reports: files changed, decisions, tests run, results, blockers and follow-up tasks.
- One agent owns each module; other agents propose changes rather than editing the same files concurrently.
- Integrate through typed interfaces and small pull requests/commits.
- Architecture and accounting changes require reviewer approval.

## 4. Definition of done
A task is done only when:
- Implementation matches the specification.
- Types/lint pass.
- Relevant automated tests pass.
- Loading, empty, success and error states are handled.
- No secrets or financial data are logged.
- Documentation is updated.
- Reviewer has checked data integrity and regressions.

## 5. Suggested root `AGENTS.md`
Copy this short policy into the repository root:

> Build an offline-first Android personal finance app using React Native, Expo development builds, TypeScript, SQLite and Drizzle ORM. Do not add backend, cloud sync, login or remote analytics. Store money as integer paise. All financial mutations must go through tested domain services and SQLite transactions. Category allocation is a transfer, not spending. Friend loans are receivables, not ordinary expenses. Follow the PRD, UX, architecture, data-model and backup specifications in the `docs/` folder. Backup uses Android SAF and WorkManager, with best-effort scheduling around 9:30 PM, encrypted versioned snapshots and seven-day automatic-backup retention. Restore must validate and stage data before replacing the live database. Never silently delete user data. Run tests and report actual results; do not claim unrun tests passed.
