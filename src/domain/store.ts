import { CleanupPreview } from './services/cleanupService';
import { BackupSnapshot } from '../platform/backup/backupService';
import {
  BalancesSnapshot,
  CategoryBalance,
  ISODateTime,
  LedgerEntryType,
  LoanSummary,
  MonthlySummary,
  Paise,
  YearMonth,
} from './types';

export interface LedgerEntryView {
  id: string;
  entryType: LedgerEntryType;
  amountPaise: Paise;
  occurredAt: ISODateTime;
  categoryId: string | null;
  categoryName: string | null;
  friendId: string | null;
  loanId: string | null;
  relatedEntryId?: string | null;
  title: string | null;
  merchant: string | null;
  note: string | null;
  isReversed: boolean;
}

export interface FriendView {
  id: string;
  displayName: string;
  phone: string | null;
  note: string | null;
}

export interface IFinanceStore {
  getBalances(): BalancesSnapshot;
  getMonthlySummary(month: YearMonth): MonthlySummary;
  getCumulativeSavedPaise(beforeMonth?: YearMonth): Paise;
  carrySavedMonthToMain(month: YearMonth): string;
  listCategoryBalances(includeArchived?: boolean): CategoryBalance[];
  listEntries(filter?: { month?: YearMonth; categoryId?: string; datePrefix?: string }): LedgerEntryView[];
  listFriends(): FriendView[];
  listLoans(): LoanSummary[];

  addMoney(input: { amountPaise: Paise; occurredAt?: ISODateTime; note?: string }): string;
  removeMoney(input: { amountPaise: Paise; reason: string; occurredAt?: ISODateTime }): string;
  createCategory(input: {
    name: string;
    initialAllocationPaise?: Paise;
    colour?: string;
    occurredAt?: ISODateTime;
  }): string;
  renameCategory(categoryId: string, name: string): void;
  deleteCategory(categoryId: string): { archived: boolean; returnedPaise: Paise };
  allocateToCategory(input: {
    categoryId: string;
    amountPaise: Paise;
    isTopUp?: boolean;
    occurredAt?: ISODateTime;
  }): string;
  returnFromCategory(input: { categoryId: string; amountPaise: Paise; occurredAt?: ISODateTime }): string;
  recordExpense(input: {
    amountPaise: Paise;
    categoryId: string | null;
    occurredAt?: ISODateTime;
    title?: string;
    merchant?: string;
    note?: string;
  }): string;
  reverseEntry(entryId: string, reason: string): string;

  addFriend(input: { displayName: string; phone?: string; note?: string }): string;
  createLoan(input: {
    friendId: string;
    principalPaise: Paise;
    lentAt?: ISODateTime;
    dueAt?: ISODateTime;
    note?: string;
  }): string;
  recordRepayment(input: { loanId: string; amountPaise: Paise; paidAt?: ISODateTime; note?: string }): string;
  deleteRepaidLoan(loanId: string): void;

  exportBackupSnapshot(includesAttachments?: boolean): BackupSnapshot;
  restoreFromSnapshot(snapshot: BackupSnapshot): void;
  getOutdatedRetentionMonths(): number;
  setOutdatedRetentionMonths(months: number): void;
  previewCleanup(cutoffIso: ISODateTime): CleanupPreview;
  executeCleanup(cutoffIso: ISODateTime): { deletedCount: number; preservedOpeningMainPaise: Paise };
  resetAllData(): void;
}
