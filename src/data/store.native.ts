import { desc } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import * as SQLite from 'expo-sqlite';
import { AppDatabase } from './db/client';
import { initializeDatabaseSchema } from './db/migrate';
import * as schema from './db/schema';
import { CleanupService } from '../domain/services/cleanupService';
import { LedgerService } from '../domain/services/ledgerService';
import { LendingService } from '../domain/services/lendingService';
import { BackupSnapshot, validateBackupSnapshot } from '../platform/backup/backupService';
import { nowIso } from '../utils/date';
import { FriendView, IFinanceStore, LedgerEntryView } from '../domain/store';
import { DomainError, LedgerEntryType, Paise } from '../domain/types';
import { asPaise } from '../utils/money';

class NativeFinanceStore implements IFinanceStore {
  private readonly sqlite: SQLite.SQLiteDatabase;
  private readonly db: AppDatabase;
  private readonly ledger: LedgerService;
  private readonly lending: LendingService;
  private readonly cleanup: CleanupService;

  constructor() {
    const sqlite = SQLite.openDatabaseSync('expense_tracker.db');
    initializeDatabaseSchema({ exec: (sql: string) => sqlite.execSync(sql) });
    this.sqlite = sqlite;
    this.db = drizzle(sqlite, { schema }) as unknown as AppDatabase;
    this.ledger = new LedgerService(this.db, { manualPriorCarryOver: true });
    this.lending = new LendingService(this.db);
    this.cleanup = new CleanupService(this.db);
  }

  getBalances = () => this.ledger.getBalances();
  getMonthlySummary = (month: string) => this.ledger.getMonthlySummary(month);
  getCumulativeSavedPaise = (beforeMonth?: string) =>
    this.ledger.getCumulativeSavedPaise(beforeMonth);
  carrySavedMonthToMain = (month: string) => this.ledger.carrySavedMonthToMain(month);
  listCategoryBalances = (includeArchived = false) =>
    this.ledger.listCategoryBalances(includeArchived);

  listEntries(filter?: { month?: string; categoryId?: string; datePrefix?: string }): LedgerEntryView[] {
    const rows = this.db
      .select()
      .from(schema.ledgerEntries)
      .orderBy(desc(schema.ledgerEntries.occurredAt))
      .all();
    const cats = this.db.select().from(schema.categories).all();
    const catMap = new Map(cats.map((c) => [c.id, c.name]));

    return rows
      .filter((r) => {
        if (filter?.month && !r.occurredAt.startsWith(filter.month)) return false;
        if (filter?.datePrefix && !r.occurredAt.startsWith(filter.datePrefix)) return false;
        if (filter?.categoryId && r.categoryId !== filter.categoryId) return false;
        return true;
      })
      .map((r) => ({
        id: r.id,
        entryType: r.entryType as LedgerEntryType,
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
    return this.db
      .select()
      .from(schema.friends)
      .all()
      .map((f) => ({
        id: f.id,
        displayName: f.displayName,
        phone: f.phone,
        note: f.note,
      }));
  }

  listLoans = () => this.lending.listLoans();
  addMoney = (input: { amountPaise: Paise; occurredAt?: string; note?: string }) =>
    this.ledger.addMoney(input);
  removeMoney = (input: { amountPaise: Paise; reason: string; occurredAt?: string }) =>
    this.ledger.removeMoney(input);
  createCategory = (input: {
    name: string;
    initialAllocationPaise?: Paise;
    colour?: string;
    occurredAt?: string;
  }) => this.ledger.createCategory(input);
  renameCategory = (categoryId: string, name: string) =>
    this.ledger.renameCategory(categoryId, name);
  deleteCategory = (categoryId: string) => this.ledger.deleteCategory(categoryId);
  allocateToCategory = (input: {
    categoryId: string;
    amountPaise: Paise;
    isTopUp?: boolean;
    occurredAt?: string;
  }) => this.ledger.allocateToCategory(input);
  returnFromCategory = (input: { categoryId: string; amountPaise: Paise; occurredAt?: string }) =>
    this.ledger.returnFromCategory(input);
  recordExpense = (input: {
    amountPaise: Paise;
    categoryId: string | null;
    occurredAt?: string;
    title?: string;
    merchant?: string;
    note?: string;
  }) => this.ledger.recordExpense(input);
  reverseEntry = (entryId: string, reason: string) => this.ledger.reverseEntry(entryId, reason);
  addFriend = (input: { displayName: string; phone?: string; note?: string }) =>
    this.lending.addFriend(input);
  createLoan = (input: {
    friendId: string;
    principalPaise: Paise;
    lentAt?: string;
    dueAt?: string;
    note?: string;
  }) => this.lending.createLoan(input);
  recordRepayment = (input: { loanId: string; amountPaise: Paise; paidAt?: string; note?: string }) =>
    this.lending.recordRepayment(input);
  deleteRepaidLoan = (loanId: string) => this.lending.deleteRepaidLoan(loanId);

  exportBackupSnapshot(includesAttachments = false): BackupSnapshot {
    return {
      formatVersion: 1,
      schemaVersion: 1,
      createdAt: nowIso(),
      includesAttachments,
      data: {
        categories: this.db.select().from(schema.categories).all(),
        friends: this.db.select().from(schema.friends).all(),
        loans: this.db.select().from(schema.loans).all(),
        ledgerEntries: this.db.select().from(schema.ledgerEntries).all(),
        loanRepayments: this.db.select().from(schema.loanRepayments).all(),
      },
    };
  }

  restoreFromSnapshot(snapshot: BackupSnapshot): void {
    validateBackupSnapshot(snapshot);
    const now = nowIso();
    this.db.transaction((tx) => {
      tx.delete(schema.loanRepayments).run();
      tx.delete(schema.ledgerEntries).run();
      tx.delete(schema.loans).run();
      tx.delete(schema.friends).run();
      tx.delete(schema.categories).run();

      for (const c of snapshot.data.categories) {
        tx.insert(schema.categories)
          .values({
            id: c.id,
            name: c.name,
            colour: c.colour,
            icon: c.icon,
            isArchived: c.isArchived,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
      for (const f of snapshot.data.friends) {
        tx.insert(schema.friends)
          .values({
            id: f.id,
            displayName: f.displayName,
            phone: f.phone,
            note: f.note,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
      for (const l of snapshot.data.loans) {
        tx.insert(schema.loans)
          .values({
            id: l.id,
            friendId: l.friendId,
            principalPaise: l.principalPaise,
            lentAt: l.lentAt,
            dueAt: l.dueAt,
            note: l.note,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
      for (const e of snapshot.data.ledgerEntries) {
        tx.insert(schema.ledgerEntries)
          .values({
            id: e.id,
            entryType: e.entryType,
            amountPaise: e.amountPaise,
            occurredAt: e.occurredAt,
            categoryId: e.categoryId,
            friendId: e.friendId,
            loanId: e.loanId,
            isReversed: e.isReversed,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
    });
  }

  getOutdatedRetentionMonths(): number {
    try {
      const row = this.sqlite.getFirstSync<{ value: string }>(
        'SELECT value FROM kv_prefs WHERE key = ?',
        ['outdated_retention_months'],
      );
      const parsed = row ? Number.parseInt(row.value, 10) : Number.NaN;
      return Number.isFinite(parsed) && parsed >= 1 ? parsed : 12;
    } catch {
      return 12;
    }
  }

  setOutdatedRetentionMonths(months: number): void {
    const whole = Math.floor(months);
    if (!Number.isFinite(whole) || whole < 1 || whole > 120) {
      throw new DomainError('VALIDATION_ERROR', 'Retention months must be between 1 and 120.');
    }
    this.sqlite.runSync(
      'INSERT OR REPLACE INTO kv_prefs (key, value) VALUES (?, ?)',
      ['outdated_retention_months', String(whole)],
    );
  }

  previewCleanup = (cutoffIso: string) => this.cleanup.previewOutdatedData(cutoffIso);
  executeCleanup = (cutoffIso: string) => this.cleanup.executeCleanup(cutoffIso);

  resetAllData(): void {
    this.db.transaction((tx) => {
      tx.delete(schema.loanRepayments).run();
      tx.delete(schema.ledgerEntries).run();
      tx.delete(schema.loans).run();
      tx.delete(schema.friends).run();
      tx.delete(schema.categories).run();
      tx.delete(schema.monthlySnapshots).run();
    });
  }
}

let singleton: IFinanceStore | null = null;

export function getFinanceStore(): IFinanceStore {
  if (!singleton) {
    singleton = new NativeFinanceStore();
  }
  return singleton;
}
