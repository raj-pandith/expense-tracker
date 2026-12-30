import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { describe, expect, it } from 'vitest';
import { AppDatabase } from '../../src/data/db/client';
import { initializeDatabaseSchema } from '../../src/data/db/migrate';
import * as schema from '../../src/data/db/schema';
import { CleanupService } from '../../src/domain/services/cleanupService';
import { LedgerService } from '../../src/domain/services/ledgerService';
import { LendingService } from '../../src/domain/services/lendingService';
import { inrToPaise } from '../../src/utils/money';

describe('Outdated Data Cleanup (Phase 6)', () => {
  it('deletes old non-loan entries, protects unresolved loans, and preserves opening snapshot', () => {
    const sqlite = new Database(':memory:');
    initializeDatabaseSchema(sqlite);
    const db = drizzle(sqlite, { schema }) as unknown as AppDatabase;

    const ledger = new LedgerService(db);
    const lending = new LendingService(db);
    const cleanup = new CleanupService(db);

    // Old entries (> 1 year ago)
    ledger.addMoney({ amountPaise: inrToPaise('10000'), occurredAt: '2025-01-05T10:00:00.000' });
    ledger.recordExpense({
      amountPaise: inrToPaise('2000'),
      categoryId: null,
      occurredAt: '2025-02-10T10:00:00.000',
    });

    // Old unresolved friend loan (must be protected!)
    const friendId = lending.addFriend({ displayName: 'Rohan' });
    lending.createLoan({
      friendId,
      principalPaise: inrToPaise('1500'),
      lentAt: '2025-03-01T10:00:00.000',
    });

    // Old repaid friend loan (must also be protected!)
    const oldRepaidLoanId = lending.createLoan({
      friendId,
      principalPaise: inrToPaise('500'),
      lentAt: '2025-02-01T10:00:00.000',
    });
    lending.recordRepayment({
      loanId: oldRepaidLoanId,
      amountPaise: inrToPaise('500'),
      paidAt: '2025-02-15T10:00:00.000',
    });

    // Recent entry (< 1 year ago)
    ledger.addMoney({ amountPaise: inrToPaise('5000'), occurredAt: '2026-11-01T10:00:00.000' });

    const cutoff = '2025-12-28T00:00:00.000';
    const preview = cleanup.previewOutdatedData(cutoff);
    expect(preview.eligibleEntryCount).toBe(2);
    expect(preview.protectedLoanEntryCount).toBe(3);
    expect(preview.openingMainPaiseAtCutoff).toBe(800000);

    const result = cleanup.executeCleanup(cutoff);
    expect(result.deletedCount).toBe(2);
    expect(result.preservedOpeningMainPaise).toBe(800000);
    expect(lending.listLoans()).toHaveLength(2);
    expect(lending.listLoans()[0].outstandingPaise).toBe(150000);
  });
});
