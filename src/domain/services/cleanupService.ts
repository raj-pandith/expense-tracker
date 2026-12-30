import { inArray } from 'drizzle-orm';
import { AppDatabase } from '../../data/db/client';
import { ledgerEntries, loanRepayments, loans, monthlySnapshots } from '../../data/db/schema';
import { computeBalancesFromLedger } from '../../domain/calculations/balances';
import { ISODateTime, Paise } from '../../domain/types';
import { nowIso, toYearMonth } from '../../utils/date';
import { generateId } from '../../utils/id';
import { asPaise } from '../../utils/money';

export interface CleanupPreview {
  cutoffIso: ISODateTime;
  eligibleEntryCount: number;
  protectedLoanEntryCount: number;
  openingMainPaiseAtCutoff: Paise;
}

export class CleanupService {
  constructor(private readonly db: AppDatabase) {}

  previewOutdatedData(cutoffIso: ISODateTime): CleanupPreview {
    const allEntries = this.db.select().from(ledgerEntries).all();

    const oldEntries = allEntries.filter((e) => e.occurredAt < cutoffIso);
    const eligible = oldEntries.filter(
      (e) =>
        e.loanId === null &&
        e.entryType !== 'FRIEND_LOAN' &&
        e.entryType !== 'FRIEND_REPAYMENT',
    );
    const protectedCount = oldEntries.length - eligible.length;

    const preCutoffBal = computeBalancesFromLedger(eligible);

    return {
      cutoffIso,
      eligibleEntryCount: eligible.length,
      protectedLoanEntryCount: protectedCount,
      openingMainPaiseAtCutoff: preCutoffBal.mainMoneyPaise,
    };
  }

  executeCleanup(cutoffIso: ISODateTime): { deletedCount: number; preservedOpeningMainPaise: Paise } {
    return this.db.transaction((tx) => {
      const allEntries = tx.select().from(ledgerEntries).all();

      const eligibleIds = allEntries
        .filter(
          (e) =>
            e.occurredAt < cutoffIso &&
            e.loanId === null &&
            e.entryType !== 'FRIEND_LOAN' &&
            e.entryType !== 'FRIEND_REPAYMENT',
        )
        .map((e) => e.id);

      if (eligibleIds.length === 0) {
        return { deletedCount: 0, preservedOpeningMainPaise: asPaise(0) };
      }

      const eligibleRows = allEntries.filter((e) => eligibleIds.includes(e.id));
      const openingBal = computeBalancesFromLedger(eligibleRows);

      // Save opening balance snapshot for the cutoff boundary
      tx.insert(monthlySnapshots)
        .values({
          id: generateId('snap'),
          month: toYearMonth(cutoffIso),
          addedPaise: 0,
          spentPaise: 0,
          removedPaise: 0,
          savedPaise: 0,
          monthEndAvailablePaise: openingBal.totalAvailableCashPaise,
          openingMainPaise: openingBal.mainMoneyPaise,
          createdAt: nowIso(),
        })
        .onConflictDoNothing()
        .run();

      tx.delete(ledgerEntries).where(inArray(ledgerEntries.id, eligibleIds)).run();

      return {
        deletedCount: eligibleIds.length,
        preservedOpeningMainPaise: openingBal.mainMoneyPaise,
      };
    });
  }
}
