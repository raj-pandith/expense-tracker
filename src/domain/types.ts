export type Paise = number & { readonly __brand: 'Paise' };
export type ISODateTime = string;
export type YearMonth = string; // YYYY-MM

export type LedgerEntryType =
  | 'MONEY_ADDED'
  | 'MONEY_REMOVED'
  | 'CATEGORY_ALLOCATED'
  | 'CATEGORY_RETURNED'
  | 'CATEGORY_TOP_UP'
  | 'EXPENSE'
  | 'FRIEND_LOAN'
  | 'FRIEND_REPAYMENT'
  | 'CORRECTION';

export type LoanStatus = 'PENDING' | 'PARTIALLY_REPAID' | 'REPAID' | 'OVERDUE';

export type DockEdge = 'left' | 'right';

export interface MonthlySummary {
  month: YearMonth;
  addedPaise: Paise;
  spentPaise: Paise;
  removedPaise: Paise;
  savedPaise: Paise;
  monthEndAvailablePaise: Paise;
}

export interface BalancesSnapshot {
  mainMoneyPaise: Paise;
  totalCategoryPaise: Paise;
  totalAvailableCashPaise: Paise;
  outstandingReceivablesPaise: Paise;
  totalNetPositionPaise: Paise;
}

export interface CategoryBalance {
  categoryId: string;
  name: string;
  colour: string | null;
  icon: string | null;
  isArchived: boolean;
  allocatedPaise: Paise;
  spentPaise: Paise;
  returnedPaise: Paise;
  remainingPaise: Paise;
}

export interface LoanSummary {
  id: string;
  friendId: string;
  friendName: string;
  principalPaise: Paise;
  repaidPaise: Paise;
  outstandingPaise: Paise;
  lentAt: ISODateTime;
  dueAt: ISODateTime | null;
  lastRepaidAt: ISODateTime | null;
  note: string | null;
  status: LoanStatus;
}

export class DomainError extends Error {
  constructor(
    public readonly code:
      | 'INVALID_AMOUNT'
      | 'INSUFFICIENT_MAIN_BALANCE'
      | 'INSUFFICIENT_CATEGORY_BALANCE'
      | 'CATEGORY_NOT_FOUND'
      | 'CATEGORY_ARCHIVED'
      | 'CATEGORY_HAS_BALANCE'
      | 'FRIEND_NOT_FOUND'
      | 'LOAN_NOT_FOUND'
      | 'REPAYMENT_EXCEEDS_OUTSTANDING'
      | 'ENTRY_NOT_FOUND'
      | 'ENTRY_ALREADY_REVERSED'
      | 'VALIDATION_ERROR',
    message: string,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
