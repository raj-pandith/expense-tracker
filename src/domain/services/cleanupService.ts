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
    const allLoans = this.db.select().from(loans).all();
    const allReps = this.db.select().from(loanRepayments).all();

    const repMap = new Map<string, number>();
    for (const r of allReps) {
      repMap.set(r.loanId, (repMap.get(r.loanId) ?? 0) + r.amountPaise);
    }
    const unresolvedLoanIds = new Set(
      allLoans
        .filter((l) => l.principalPaise - (repMap.get(l.id) ?? 0) > 0)
        .map((l) => l.id),
    );

    const oldEntries = allEntries.filter((e) => e.occurredAt < cutoffIso);
    const eligible = oldEntries.filter(
      (e) => e.loanId === null || !unresolvedLoanIds.has(e.loanId),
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
      const allLoans = tx.select().from(loans).all();
      const allReps = tx.select().from(loanRepayments).all();

      const repMap = new Map<string, number>();
      for (const r of allReps) {
        repMap.set(r.loanId, (repMap.get(r.loanId) ?? 0) + r.amountPaise);
      }
      const unresolvedLoanIds = new Set(
        allLoans
          .filter((l) => l.principalPaise - (repMap.get(l.id) ?? 0) > 0)
          .map((l) => l.id),
      );

      const eligibleIds = allEntries
        .filter(
          (e) =>
            e.occurredAt < cutoffIso &&
            (e.loanId === null || !unresolvedLoanIds.has(e.loanId)),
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

      // Remove repayments tied to resolved old loans before deleting ledger entries
      const resolvedOldLoanIds = new Set(
        eligibleRows.map((e) => e.loanId).filter((id): id is string => id !== null),
      );
      if (resolvedOldLoanIds.size > 0) {
        tx.delete(loanRepayments)
          .where(inArray(loanRepayments.loanId, [...resolvedOldLoanIds]))
          .run();
      }

      tx.delete(ledgerEntries).where(inArray(ledgerEntries.id, eligibleIds)).run();

      return {
        deletedCount: eligibleIds.length,
        preservedOpeningMainPaise: openingBal.mainMoneyPaise,
      };
    });
  }
}
