import {
  BalancesSnapshot,
  ISODateTime,
  LedgerEntryType,
  LoanStatus,
  MonthlySummary,
  Paise,
  YearMonth,
} from '../types';
import { getMonthBounds, isIsoBefore } from '../../utils/date';
import { asPaise } from '../../utils/money';

export interface LedgerRowLike {
  id: string;
  entryType: string;
  amountPaise: number;
  occurredAt: string;
  categoryId: string | null;
  friendId: string | null;
  loanId: string | null;
  relatedEntryId?: string | null;
  isReversed: boolean;
}

export interface LoanRowLike {
  id: string;
  friendId: string;
  principalPaise: number;
  lentAt: string;
  dueAt: string | null;
  note: string | null;
}

export interface RepaymentRowLike {
  loanId: string;
  amountPaise: number;
}

export function computeBalancesFromLedger(
  entries: readonly LedgerRowLike[],
  loans: readonly LoanRowLike[] = [],
  repayments: readonly RepaymentRowLike[] = [],
  openingMainPaise: number = 0,
  mainMonthCutoff?: YearMonth,
): BalancesSnapshot {
  let main = openingMainPaise;
  let totalCategory = 0;

  for (const entry of entries) {
    if (entry.isReversed) continue;
    const amt = entry.amountPaise;
    const affectsMain = !mainMonthCutoff || entry.occurredAt.slice(0, 7) >= mainMonthCutoff;

    switch (entry.entryType as LedgerEntryType) {
      case 'MONEY_ADDED':
        if (affectsMain) main += amt;
        break;
      case 'MONEY_REMOVED':
        if (affectsMain) main -= amt;
        break;
      case 'CATEGORY_ALLOCATED':
      case 'CATEGORY_TOP_UP':
        if (affectsMain) {
          main -= amt;
          totalCategory += amt;
        }
        break;
      case 'CATEGORY_RETURNED':
        if (affectsMain) {
          main += amt;
          totalCategory -= amt;
        }
        break;
      case 'EXPENSE':
        if (entry.categoryId === null) {
          if (affectsMain) main -= amt;
        } else {
          if (affectsMain) totalCategory -= amt;
        }
        break;
      case 'FRIEND_LOAN':
        if (affectsMain) main -= amt;
        break;
      case 'FRIEND_REPAYMENT':
        if (affectsMain) main += amt;
        break;
      case 'CORRECTION':
        // Audit marker for reversed entries; original entry has isReversed = true.
        break;
    }
  }

  let totalLent = 0;
  for (const loan of loans) {
    totalLent += loan.principalPaise;
  }
  let totalRepaid = 0;
  for (const rep of repayments) {
    totalRepaid += rep.amountPaise;
  }

  const outstandingReceivables = totalLent - totalRepaid;
  const totalAvailableCash = main + totalCategory;

  return {
    mainMoneyPaise: asPaise(main),
    totalCategoryPaise: asPaise(totalCategory),
    totalAvailableCashPaise: asPaise(totalAvailableCash),
    outstandingReceivablesPaise: asPaise(outstandingReceivables),
    totalNetPositionPaise: asPaise(totalAvailableCash + outstandingReceivables),
  };
}

export function computeCategoryBalance(
  categoryId: string,
  entries: readonly LedgerRowLike[],
  month?: YearMonth,
): { allocatedPaise: Paise; spentPaise: Paise; returnedPaise: Paise; remainingPaise: Paise } {
  let allocated = 0;
  let spent = 0;
  let returned = 0;
  const bounds = month ? getMonthBounds(month) : null;

  for (const entry of entries) {
    if (entry.isReversed || entry.categoryId !== categoryId) continue;
    if (bounds && (entry.occurredAt < bounds.start || entry.occurredAt >= bounds.endExclusive)) {
      continue;
    }
    const amt = entry.amountPaise;

    switch (entry.entryType as LedgerEntryType) {
      case 'CATEGORY_ALLOCATED':
      case 'CATEGORY_TOP_UP':
        allocated += amt;
        break;
      case 'CATEGORY_RETURNED':
        returned += amt;
        break;
      case 'EXPENSE':
        spent += amt;
        break;
    }
  }

  return {
    allocatedPaise: asPaise(allocated),
    spentPaise: asPaise(spent),
    returnedPaise: asPaise(returned),
    remainingPaise: asPaise(allocated - spent - returned),
  };
}

export function computeMonthlySummaryFromLedger(
  month: YearMonth,
  entries: readonly LedgerRowLike[],
  openingMainPaise: number = 0,
): MonthlySummary {
  const { start, endExclusive } = getMonthBounds(month);

  let added = 0;
  let spent = 0;
  let removed = 0;
  let monthEndCash = openingMainPaise;

  for (const entry of entries) {
    if (entry.isReversed) continue;
    const amt = entry.amountPaise;
    const inMonth = entry.occurredAt >= start && entry.occurredAt < endExclusive;
    const upToMonthEnd = entry.occurredAt < endExclusive;

    if (inMonth) {
      switch (entry.entryType as LedgerEntryType) {
        case 'MONEY_ADDED':
          if (!entry.relatedEntryId?.startsWith('CARRY_SAVED:')) {
            added += amt;
          }
          break;
        case 'EXPENSE':
          spent += amt;
          break;
        case 'MONEY_REMOVED':
          removed += amt;
          break;
      }
    }

    if (upToMonthEnd) {
      switch (entry.entryType as LedgerEntryType) {
        case 'MONEY_ADDED':
        case 'FRIEND_REPAYMENT':
          monthEndCash += amt;
          break;
        case 'MONEY_REMOVED':
        case 'EXPENSE':
        case 'FRIEND_LOAN':
          monthEndCash -= amt;
          break;
        // CATEGORY_ALLOCATED, CATEGORY_TOP_UP, CATEGORY_RETURNED are net-zero on total cash
      }
    }
  }

  return {
    month,
    addedPaise: asPaise(added),
    spentPaise: asPaise(spent),
    removedPaise: asPaise(removed),
    savedPaise: asPaise(added - spent - removed),
    monthEndAvailablePaise: asPaise(monthEndCash),
  };
}

/**
 * Computes a month's cumulative saved amount as:
 * remaining main money of that month + unused money in categories from that month.
 */
export function computeMonthCumulativeSavedPaise(
  month: YearMonth,
  entries: readonly LedgerRowLike[],
): Paise {
  const { start, endExclusive } = getMonthBounds(month);
  let main = 0;
  let categoryUnused = 0;

  for (const entry of entries) {
    if (entry.isReversed) continue;
    if (entry.occurredAt < start || entry.occurredAt >= endExclusive) continue;
    const amt = entry.amountPaise;

    switch (entry.entryType as LedgerEntryType) {
      case 'MONEY_ADDED':
        if (!entry.relatedEntryId?.startsWith('CARRY_SAVED:')) {
          main += amt;
        }
        break;
      case 'MONEY_REMOVED':
        main -= amt;
        break;
      case 'CATEGORY_ALLOCATED':
      case 'CATEGORY_TOP_UP':
        main -= amt;
        categoryUnused += amt;
        break;
      case 'CATEGORY_RETURNED':
        main += amt;
        categoryUnused -= amt;
        break;
      case 'EXPENSE':
        if (entry.categoryId === null) {
          main -= amt;
        } else {
          categoryUnused -= amt;
        }
        break;
      case 'FRIEND_LOAN':
        main -= amt;
        break;
      case 'FRIEND_REPAYMENT':
        main += amt;
        break;
    }
  }

  return asPaise(main + categoryUnused);
}

export function computeLoanStatus(
  principalPaise: number,
  repaidPaise: number,
  dueAt: ISODateTime | null,
  now: ISODateTime,
): LoanStatus {
  const outstanding = principalPaise - repaidPaise;
  if (outstanding <= 0) return 'REPAID';
  if (dueAt !== null && isIsoBefore(dueAt, now)) return 'OVERDUE';
  if (repaidPaise > 0) return 'PARTIALLY_REPAID';
  return 'PENDING';
}
