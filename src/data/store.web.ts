import {
  computeBalancesFromLedger,
  computeCategoryBalance,
  computeLoanStatus,
  computeMonthCumulativeSavedPaise,
  computeMonthlySummaryFromLedger,
} from '../domain/calculations/balances';
import { CleanupPreview } from '../domain/services/cleanupService';
import { FriendView, IFinanceStore, LedgerEntryView } from '../domain/store';
import { BackupSnapshot, validateBackupSnapshot } from '../platform/backup/backupService';
import {
  BalancesSnapshot,
  CategoryBalance,
  DomainError,
  ISODateTime,
  LedgerEntryType,
  LoanSummary,
  MonthlySummary,
  Paise,
  YearMonth,
} from '../domain/types';
import { formatYearMonth, nowIso, toYearMonth } from '../utils/date';
import { generateId } from '../utils/id';
import { asPaise, positivePaise } from '../utils/money';

interface WebState {
  categories: Array<{
    id: string;
    name: string;
    colour: string | null;
    icon: string | null;
    isArchived: boolean;
  }>;
  entries: Array<{
    id: string;
    entryType: LedgerEntryType;
    amountPaise: number;
    occurredAt: string;
    categoryId: string | null;
    friendId: string | null;
    loanId: string | null;
    relatedEntryId: string | null;
    title: string | null;
    merchant: string | null;
    note: string | null;
    isReversed: boolean;
  }>;
  friends: FriendView[];
  loans: Array<{
    id: string;
    friendId: string;
    principalPaise: number;
    lentAt: string;
    dueAt: string | null;
    note: string | null;
  }>;
  repayments: Array<{
    id: string;
    loanId: string;
    amountPaise: number;
    paidAt: string;
    note: string | null;
  }>;
}

const STORAGE_KEY = 'expense_tracker_web_state_v1';

function loadState(): WebState {
  try {
    const raw = typeof globalThis.localStorage !== 'undefined'
      ? globalThis.localStorage.getItem(STORAGE_KEY)
      : null;
    if (raw) {
      return JSON.parse(raw) as WebState;
    }
  } catch {
    // Ignore storage read errors and start fresh
  }
  return { categories: [], entries: [], friends: [], loans: [], repayments: [] };
}

function saveState(state: WebState): void {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore quota errors
  }
}

class WebFinanceStore implements IFinanceStore {
  private state: WebState = loadState();

  private persist() {
    saveState(this.state);
  }

  getBalances(occurredAt?: ISODateTime): BalancesSnapshot {
    return computeBalancesFromLedger(
      this.state.entries,
      this.state.loans,
      this.state.repayments,
      0,
      toYearMonth(occurredAt ?? nowIso()),
    );
  }

  getMonthlySummary(month: YearMonth): MonthlySummary {
    return computeMonthlySummaryFromLedger(month, this.state.entries);
  }

  getCumulativeSavedPaise(beforeMonth?: YearMonth): Paise {
    const months = new Set<YearMonth>();
    for (const e of this.state.entries) {
      if (!e.isReversed) {
        const m = toYearMonth(e.occurredAt);
        if (!beforeMonth || m < beforeMonth) {
          months.add(m);
        }
      }
    }
    let total = 0;
    for (const m of months) {
      total += computeMonthlySummaryFromLedger(m, this.state.entries).savedPaise;
    }
    return asPaise(total);
  }

  carrySavedMonthToMain(month: YearMonth): string {
    const carryKey = `CARRY_SAVED:${month}`;
    const alreadyAdded = this.state.entries.some(
      (e) => !e.isReversed && e.relatedEntryId === carryKey,
    );
    if (alreadyAdded) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Savings for this month were already added to Main Money.',
      );
    }
    const savedPaise = computeMonthCumulativeSavedPaise(month, this.state.entries);
    if (savedPaise <= 0) {
      throw new DomainError('VALIDATION_ERROR', 'No positive savings to add from this month.');
    }
    const id = generateId('led');
    this.state.entries.push({
      id,
      entryType: 'MONEY_ADDED',
      amountPaise: savedPaise,
      occurredAt: nowIso(),
      categoryId: null,
      friendId: null,
      loanId: null,
      relatedEntryId: carryKey,
      title: `Saved from ${formatYearMonth(month)}`,
      merchant: null,
      note: `Carried over from ${month}`,
      isReversed: false,
    });
    this.persist();
    return id;
  }

  listCategoryBalances(includeArchived = false): CategoryBalance[] {
    const currentMonth = toYearMonth(nowIso());
    return this.state.categories
      .filter((c) => includeArchived || !c.isArchived)
      .map((c) => ({
        categoryId: c.id,
        name: c.name,
        colour: c.colour,
        icon: c.icon,
        isArchived: c.isArchived,
        ...computeCategoryBalance(c.id, this.state.entries, currentMonth),
      }));
  }

  listEntries(filter?: {
    month?: YearMonth;
    categoryId?: string;
    datePrefix?: string;
  }): LedgerEntryView[] {
    const catMap = new Map(this.state.categories.map((c) => [c.id, c.name]));
    return [...this.state.entries]
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .filter((r) => {
        if (filter?.month && !r.occurredAt.startsWith(filter.month)) return false;
        if (filter?.datePrefix && !r.occurredAt.startsWith(filter.datePrefix)) return false;
        if (filter?.categoryId && r.categoryId !== filter.categoryId) return false;
        return true;
      })
      .map((r) => ({
        id: r.id,
        entryType: r.entryType,
        amountPaise: asPaise(r.amountPaise),
        occurredAt: r.occurredAt,
        categoryId: r.categoryId,
        categoryName: r.categoryId ? (catMap.get(r.categoryId) ?? null) : null,
        friendId: r.friendId,
        loanId: r.loanId,
        relatedEntryId: r.relatedEntryId,
        title: r.title,
        merchant: r.merchant,
        note: r.note,
        isReversed: r.isReversed,
      }));
  }

  listFriends(): FriendView[] {
    return [...this.state.friends];
  }

  listLoans(): LoanSummary[] {
    const now = nowIso();
    const friendMap = new Map(this.state.friends.map((f) => [f.id, f.displayName]));
    const repMap = new Map<string, number>();
    const lastRepaidMap = new Map<string, string>();
    for (const r of this.state.repayments) {
      repMap.set(r.loanId, (repMap.get(r.loanId) ?? 0) + r.amountPaise);
      const prev = lastRepaidMap.get(r.loanId);
      if (!prev || r.paidAt > prev) {
        lastRepaidMap.set(r.loanId, r.paidAt);
      }
    }
    return this.state.loans.map((loan) => {
      const repaid = repMap.get(loan.id) ?? 0;
      return {
        id: loan.id,
        friendId: loan.friendId,
        friendName: friendMap.get(loan.friendId) ?? 'Unknown',
        principalPaise: asPaise(loan.principalPaise),
        repaidPaise: asPaise(repaid),
        outstandingPaise: asPaise(loan.principalPaise - repaid),
        lentAt: loan.lentAt,
        dueAt: loan.dueAt,
        lastRepaidAt: lastRepaidMap.get(loan.id) ?? null,
        note: loan.note,
        status: computeLoanStatus(loan.principalPaise, repaid, loan.dueAt, now),
      };
    });
  }

  addMoney(input: { amountPaise: Paise; occurredAt?: ISODateTime; note?: string }): string {
    const amt = positivePaise(input.amountPaise);
    const id = generateId('led');
    this.state.entries.push({
      id,
      entryType: 'MONEY_ADDED',
      amountPaise: amt,
      occurredAt: input.occurredAt ?? nowIso(),
      categoryId: null,
      friendId: null,
      loanId: null,
      relatedEntryId: null,
      title: 'Money Added',
      merchant: null,
      note: input.note ?? null,
      isReversed: false,
    });
    this.persist();
    return id;
  }

  removeMoney(input: { amountPaise: Paise; reason: string; occurredAt?: ISODateTime }): string {
    const amt = positivePaise(input.amountPaise);
    if (!input.reason.trim()) {
      throw new DomainError('VALIDATION_ERROR', 'Reason is required.');
    }
    if (this.getBalances(input.occurredAt).mainMoneyPaise < amt) {
      throw new DomainError('INSUFFICIENT_MAIN_BALANCE', 'Insufficient Main Money balance.');
    }
    const id = generateId('led');
    this.state.entries.push({
      id,
      entryType: 'MONEY_REMOVED',
      amountPaise: amt,
      occurredAt: input.occurredAt ?? nowIso(),
      categoryId: null,
      friendId: null,
      loanId: null,
      relatedEntryId: null,
      title: 'Money Removed',
      merchant: null,
      note: input.reason.trim(),
      isReversed: false,
    });
    this.persist();
    return id;
  }

  createCategory(input: {
    name: string;
    initialAllocationPaise?: Paise;
    colour?: string;
    occurredAt?: ISODateTime;
  }): string {
    const name = input.name.trim();
    if (!name) throw new DomainError('VALIDATION_ERROR', 'Category name is required.');
    const amt = input.initialAllocationPaise ? positivePaise(input.initialAllocationPaise) : 0;
    if (amt > 0 && this.getBalances(input.occurredAt).mainMoneyPaise < amt) {
      throw new DomainError('INSUFFICIENT_MAIN_BALANCE', 'Insufficient Main Money for allocation.');
    }
    const catId = generateId('cat');
    this.state.categories.push({
      id: catId,
      name,
      colour: input.colour ?? null,
      icon: null,
      isArchived: false,
    });
    if (amt > 0) {
      this.state.entries.push({
        id: generateId('led'),
        entryType: 'CATEGORY_ALLOCATED',
        amountPaise: amt,
        occurredAt: input.occurredAt ?? nowIso(),
        categoryId: catId,
        friendId: null,
        loanId: null,
        relatedEntryId: null,
        title: `Allocated to ${name}`,
        merchant: null,
        note: null,
        isReversed: false,
      });
    }
    this.persist();
    return catId;
  }

  renameCategory(categoryId: string, name: string): void {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new DomainError('VALIDATION_ERROR', 'Category name is required.');
    }
    const idx = this.state.categories.findIndex((c) => c.id === categoryId);
    if (idx === -1) {
      throw new DomainError('CATEGORY_NOT_FOUND', 'Category not found.');
    }
    this.state.categories[idx] = { ...this.state.categories[idx], name: trimmed };
    this.persist();
  }

  deleteCategory(categoryId: string): { archived: boolean; returnedPaise: Paise } {
    const idx = this.state.categories.findIndex((c) => c.id === categoryId);
    if (idx === -1) {
      throw new DomainError('CATEGORY_NOT_FOUND', 'Category not found.');
    }
    const cat = this.state.categories[idx];
    const bal = computeCategoryBalance(categoryId, this.state.entries, toYearMonth(nowIso()));
    const returnedPaise = bal.remainingPaise;

    if (returnedPaise > 0) {
      this.state.entries.push({
        id: generateId('led'),
        entryType: 'CATEGORY_RETURNED',
        amountPaise: returnedPaise,
        occurredAt: nowIso(),
        categoryId,
        friendId: null,
        loanId: null,
        relatedEntryId: null,
        title: `Returned from ${cat.name}`,
        merchant: null,
        note: 'Returned on category delete',
        isReversed: false,
      });
    }

    const hasEntries =
      returnedPaise > 0 || this.state.entries.some((entry) => entry.categoryId === categoryId);

    if (hasEntries) {
      this.state.categories[idx] = { ...cat, isArchived: true };
    } else {
      this.state.categories.splice(idx, 1);
    }

    this.persist();
    return { archived: hasEntries, returnedPaise };
  }

  allocateToCategory(input: {
    categoryId: string;
    amountPaise: Paise;
    isTopUp?: boolean;
    occurredAt?: ISODateTime;
  }): string {
    const amt = positivePaise(input.amountPaise);
    const cat = this.state.categories.find((c) => c.id === input.categoryId);
    if (!cat) throw new DomainError('CATEGORY_NOT_FOUND', 'Category not found.');
    if (this.getBalances(input.occurredAt).mainMoneyPaise < amt) {
      throw new DomainError('INSUFFICIENT_MAIN_BALANCE', 'Insufficient Main Money.');
    }
    const id = generateId('led');
    this.state.entries.push({
      id,
      entryType: input.isTopUp ? 'CATEGORY_TOP_UP' : 'CATEGORY_ALLOCATED',
      amountPaise: amt,
      occurredAt: input.occurredAt ?? nowIso(),
      categoryId: cat.id,
      friendId: null,
      loanId: null,
      relatedEntryId: null,
      title: `${input.isTopUp ? 'Top-up' : 'Allocated'} to ${cat.name}`,
      merchant: null,
      note: null,
      isReversed: false,
    });
    this.persist();
    return id;
  }

  returnFromCategory(input: {
    categoryId: string;
    amountPaise: Paise;
    occurredAt?: ISODateTime;
  }): string {
    const amt = positivePaise(input.amountPaise);
    const cat = this.state.categories.find((c) => c.id === input.categoryId);
    if (!cat) throw new DomainError('CATEGORY_NOT_FOUND', 'Category not found.');
    const bal = computeCategoryBalance(
      cat.id,
      this.state.entries,
      toYearMonth(input.occurredAt ?? nowIso()),
    );
    if (bal.remainingPaise < amt) {
      throw new DomainError('INSUFFICIENT_CATEGORY_BALANCE', 'Insufficient category balance.');
    }
    const id = generateId('led');
    this.state.entries.push({
      id,
      entryType: 'CATEGORY_RETURNED',
      amountPaise: amt,
      occurredAt: input.occurredAt ?? nowIso(),
      categoryId: cat.id,
      friendId: null,
      loanId: null,
      relatedEntryId: null,
      title: `Returned from ${cat.name}`,
      merchant: null,
      note: null,
      isReversed: false,
    });
    this.persist();
    return id;
  }

  recordExpense(input: {
    amountPaise: Paise;
    categoryId: string | null;
    occurredAt?: ISODateTime;
    title?: string;
    merchant?: string;
    note?: string;
  }): string {
    const amt = positivePaise(input.amountPaise);
    if (input.categoryId !== null) {
      const bal = computeCategoryBalance(
        input.categoryId,
        this.state.entries,
        toYearMonth(input.occurredAt ?? nowIso()),
      );
      if (bal.remainingPaise < amt) {
        throw new DomainError('INSUFFICIENT_CATEGORY_BALANCE', 'Insufficient category balance.');
      }
    } else if (this.getBalances(input.occurredAt).mainMoneyPaise < amt) {
      throw new DomainError('INSUFFICIENT_MAIN_BALANCE', 'Insufficient Main Money balance.');
    }
    const id = generateId('led');
    this.state.entries.push({
      id,
      entryType: 'EXPENSE',
      amountPaise: amt,
      occurredAt: input.occurredAt ?? nowIso(),
      categoryId: input.categoryId,
      friendId: null,
      loanId: null,
      relatedEntryId: null,
      title: input.title ?? null,
      merchant: input.merchant ?? null,
      note: input.note ?? null,
      isReversed: false,
    });
    this.persist();
    return id;
  }

  reverseEntry(entryId: string, reason: string): string {
    const entry = this.state.entries.find((e) => e.id === entryId);
    if (!entry) throw new DomainError('ENTRY_NOT_FOUND', 'Entry not found.');
    if (entry.isReversed) throw new DomainError('ENTRY_ALREADY_REVERSED', 'Already reversed.');
    entry.isReversed = true;
    const corId = generateId('cor');
    this.state.entries.push({
      id: corId,
      entryType: 'CORRECTION',
      amountPaise: entry.amountPaise,
      occurredAt: nowIso(),
      categoryId: entry.categoryId,
      friendId: entry.friendId,
      loanId: entry.loanId,
      relatedEntryId: entryId,
      title: `Reversal of ${entry.entryType}`,
      merchant: null,
      note: reason.trim(),
      isReversed: false,
    });
    this.persist();
    return corId;
  }

  addFriend(input: { displayName: string; phone?: string; note?: string }): string {
    const name = input.displayName.trim();
    if (!name) throw new DomainError('VALIDATION_ERROR', 'Friend name is required.');
    const id = generateId('frd');
    this.state.friends.push({
      id,
      displayName: name,
      phone: input.phone?.trim() || null,
      note: input.note?.trim() || null,
    });
    this.persist();
    return id;
  }

  createLoan(input: {
    friendId: string;
    principalPaise: Paise;
    lentAt?: ISODateTime;
    dueAt?: ISODateTime;
    note?: string;
  }): string {
    const amt = positivePaise(input.principalPaise);
    const friend = this.state.friends.find((f) => f.id === input.friendId);
    if (!friend) throw new DomainError('FRIEND_NOT_FOUND', 'Friend not found.');
    if (this.getBalances(input.lentAt).mainMoneyPaise < amt) {
      throw new DomainError('INSUFFICIENT_MAIN_BALANCE', 'Insufficient Main Money balance.');
    }
    const loanId = generateId('loan');
    const lentAt = input.lentAt ?? nowIso();
    this.state.loans.push({
      id: loanId,
      friendId: friend.id,
      principalPaise: amt,
      lentAt,
      dueAt: input.dueAt ?? null,
      note: input.note ?? null,
    });
    this.state.entries.push({
      id: generateId('led'),
      entryType: 'FRIEND_LOAN',
      amountPaise: amt,
      occurredAt: lentAt,
      categoryId: null,
      friendId: friend.id,
      loanId,
      relatedEntryId: null,
      title: `Lent to ${friend.displayName}`,
      merchant: null,
      note: input.note ?? null,
      isReversed: false,
    });
    this.persist();
    return loanId;
  }

  recordRepayment(input: {
    loanId: string;
    amountPaise: Paise;
    paidAt?: ISODateTime;
    note?: string;
  }): string {
    const amt = positivePaise(input.amountPaise);
    const loan = this.state.loans.find((l) => l.id === input.loanId);
    if (!loan) throw new DomainError('LOAN_NOT_FOUND', 'Loan not found.');
    const repaid = this.state.repayments
      .filter((r) => r.loanId === loan.id)
      .reduce((s, r) => s + r.amountPaise, 0);
    if (amt > loan.principalPaise - repaid) {
      throw new DomainError('REPAYMENT_EXCEEDS_OUTSTANDING', 'Exceeds outstanding loan.');
    }
    const repId = generateId('rep');
    const paidAt = input.paidAt ?? nowIso();
    this.state.repayments.push({
      id: repId,
      loanId: loan.id,
      amountPaise: amt,
      paidAt,
      note: input.note ?? null,
    });
    this.state.entries.push({
      id: generateId('led'),
      entryType: 'FRIEND_REPAYMENT',
      amountPaise: amt,
      occurredAt: paidAt,
      categoryId: null,
      friendId: loan.friendId,
      loanId: loan.id,
      relatedEntryId: null,
      title: 'Friend Repayment',
      merchant: null,
      note: input.note ?? null,
      isReversed: false,
    });
    this.persist();
    return repId;
  }

  deleteRepaidLoan(loanId: string): void {
    const idx = this.state.loans.findIndex((l) => l.id === loanId);
    if (idx === -1) {
      throw new DomainError('LOAN_NOT_FOUND', 'Loan not found.');
    }
    const loan = this.state.loans[idx];
    const reps = this.state.repayments.filter((r) => r.loanId === loanId);
    const repaid = reps.reduce((sum, r) => sum + r.amountPaise, 0);
    if (loan.principalPaise - repaid > 0) {
      throw new DomainError('VALIDATION_ERROR', 'Only fully repaid loans can be deleted.');
    }
    const lastRepaidAt = reps.reduce<string | null>(
      (latest, r) => (!latest || r.paidAt > latest ? r.paidAt : latest),
      null,
    );
    const oneWeekMs = 7 * 24 * 60 * 60 * 1000;
    if (!lastRepaidAt || Date.now() - new Date(lastRepaidAt).getTime() < oneWeekMs) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Repaid loans can only be deleted 1 week after final repayment.',
      );
    }

    this.state.repayments = this.state.repayments.filter((r) => r.loanId !== loanId);
    this.state.entries = this.state.entries.filter((e) => e.loanId !== loanId);
    this.state.loans.splice(idx, 1);
    this.persist();
  }

  exportBackupSnapshot(includesAttachments = false): BackupSnapshot {
    return {
      formatVersion: 1,
      schemaVersion: 1,
      createdAt: nowIso(),
      includesAttachments,
      data: {
        categories: this.state.categories,
        friends: this.state.friends,
        loans: this.state.loans,
        ledgerEntries: this.state.entries,
        loanRepayments: this.state.repayments,
      },
    };
  }

  restoreFromSnapshot(snapshot: BackupSnapshot): void {
    validateBackupSnapshot(snapshot);
    this.state = {
      categories: snapshot.data.categories.map((c) => ({ ...c })),
      friends: snapshot.data.friends.map((f) => ({ ...f })),
      loans: snapshot.data.loans.map((l) => ({ ...l })),
      entries: snapshot.data.ledgerEntries.map((e) => ({
        ...e,
        entryType: e.entryType as LedgerEntryType,
        relatedEntryId: null,
        title: null,
        merchant: null,
        note: null,
      })),
      repayments: snapshot.data.loanRepayments.map((r, i) => ({
        id: `rep_${i}`,
        loanId: r.loanId,
        amountPaise: r.amountPaise,
        paidAt: nowIso(),
        note: null,
      })),
    };
    this.persist();
  }

  previewCleanup(cutoffIso: ISODateTime): CleanupPreview {
    const repMap = new Map<string, number>();
    for (const r of this.state.repayments) {
      repMap.set(r.loanId, (repMap.get(r.loanId) ?? 0) + r.amountPaise);
    }
    const unresolved = new Set(
      this.state.loans
        .filter((l) => l.principalPaise - (repMap.get(l.id) ?? 0) > 0)
        .map((l) => l.id),
    );
    const oldEntries = this.state.entries.filter((e) => e.occurredAt < cutoffIso);
    const eligible = oldEntries.filter((e) => e.loanId === null || !unresolved.has(e.loanId));
    const bal = computeBalancesFromLedger(eligible);
    return {
      cutoffIso,
      eligibleEntryCount: eligible.length,
      protectedLoanEntryCount: oldEntries.length - eligible.length,
      openingMainPaiseAtCutoff: bal.mainMoneyPaise,
    };
  }

  executeCleanup(cutoffIso: ISODateTime): { deletedCount: number; preservedOpeningMainPaise: Paise } {
    const preview = this.previewCleanup(cutoffIso);
    const repMap = new Map<string, number>();
    for (const r of this.state.repayments) {
      repMap.set(r.loanId, (repMap.get(r.loanId) ?? 0) + r.amountPaise);
    }
    const unresolved = new Set(
      this.state.loans
        .filter((l) => l.principalPaise - (repMap.get(l.id) ?? 0) > 0)
        .map((l) => l.id),
    );
    const before = this.state.entries.length;
    this.state.entries = this.state.entries.filter(
      (e) => !(e.occurredAt < cutoffIso && (e.loanId === null || !unresolved.has(e.loanId))),
    );
    this.persist();
    return {
      deletedCount: before - this.state.entries.length,
      preservedOpeningMainPaise: preview.openingMainPaiseAtCutoff,
    };
  }

  resetAllData(): void {
    this.state = { categories: [], entries: [], friends: [], loans: [], repayments: [] };
    this.persist();
  }
}

let singleton: IFinanceStore | null = null;

export function getFinanceStore(): IFinanceStore {
  if (!singleton) {
    singleton = new WebFinanceStore();
  }
  return singleton;
}
