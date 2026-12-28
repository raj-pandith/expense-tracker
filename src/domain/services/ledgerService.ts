import { eq } from 'drizzle-orm';
import { AppDatabase } from '../../data/db/client';
import { categories, ledgerEntries, loanRepayments, loans } from '../../data/db/schema';
import {
  computeBalancesFromLedger,
  computeCategoryBalance,
  computeMonthCumulativeSavedPaise,
  computeMonthlySummaryFromLedger,
} from '../calculations/balances';
import {
  BalancesSnapshot,
  CategoryBalance,
  DomainError,
  ISODateTime,
  MonthlySummary,
  Paise,
  YearMonth,
} from '../types';
import { formatYearMonth, nowIso, toYearMonth } from '../../utils/date';
import { asPaise, positivePaise } from '../../utils/money';
import { generateId } from '../../utils/id';

export class LedgerService {
  constructor(
    private readonly db: AppDatabase,
    private readonly options?: { manualPriorCarryOver?: boolean },
  ) {}

  private getMainCutoff(occurredAt?: ISODateTime): YearMonth | undefined {
    if (!this.options?.manualPriorCarryOver) return undefined;
    return toYearMonth(occurredAt ?? nowIso());
  }

  getBalances(): BalancesSnapshot {
    const allEntries = this.db.select().from(ledgerEntries).all();
    const allLoans = this.db.select().from(loans).all();
    const allRepayments = this.db.select().from(loanRepayments).all();
    return computeBalancesFromLedger(
      allEntries,
      allLoans,
      allRepayments,
      0,
      this.getMainCutoff(),
    );
  }

  getMonthlySummary(month: YearMonth): MonthlySummary {
    const allEntries = this.db.select().from(ledgerEntries).all();
    return computeMonthlySummaryFromLedger(month, allEntries);
  }

  getCumulativeSavedPaise(beforeMonth?: YearMonth): Paise {
    const allEntries = this.db.select().from(ledgerEntries).all();
    const months = new Set<YearMonth>();
    for (const entry of allEntries) {
      if (!entry.isReversed) {
        const m = toYearMonth(entry.occurredAt);
        if (!beforeMonth || m < beforeMonth) {
          months.add(m);
        }
      }
    }
    let total = 0;
    for (const month of months) {
      total += computeMonthlySummaryFromLedger(month, allEntries).savedPaise;
    }
    return asPaise(total);
  }

  listCategoryBalances(includeArchived = false): CategoryBalance[] {
    const allCats = this.db.select().from(categories).all();
    const allEntries = this.db.select().from(ledgerEntries).all();
    const monthScope = this.getMainCutoff();

    return allCats
      .filter((c) => includeArchived || !c.isArchived)
      .map((c) => {
        const bal = computeCategoryBalance(c.id, allEntries, monthScope);
        return {
          categoryId: c.id,
          name: c.name,
          colour: c.colour,
          icon: c.icon,
          isArchived: c.isArchived,
          ...bal,
        };
      });
  }

  createCategory(input: {
    name: string;
    initialAllocationPaise?: Paise;
    colour?: string;
    icon?: string;
    occurredAt?: ISODateTime;
  }): string {
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new DomainError('VALIDATION_ERROR', 'Category name is required.');
    }

    const now = nowIso();
    const occurredAt = input.occurredAt ?? now;
    const categoryId = generateId('cat');

    return this.db.transaction((tx) => {
      if (input.initialAllocationPaise !== undefined && input.initialAllocationPaise > 0) {
        const amt = positivePaise(input.initialAllocationPaise);
        const balances = computeBalancesFromLedger(
          tx.select().from(ledgerEntries).all(),
          [],
          [],
          0,
          this.getMainCutoff(occurredAt),
        );
        if (balances.mainMoneyPaise < amt) {
          throw new DomainError(
            'INSUFFICIENT_MAIN_BALANCE',
            'Insufficient Main Money for initial category allocation.',
          );
        }

        tx.insert(categories)
          .values({
            id: categoryId,
            name: trimmedName,
            colour: input.colour ?? null,
            icon: input.icon ?? null,
            isArchived: false,
            createdAt: now,
            updatedAt: now,
          })
          .run();

        tx.insert(ledgerEntries)
          .values({
            id: generateId('led'),
            entryType: 'CATEGORY_ALLOCATED',
            amountPaise: amt,
            occurredAt,
            categoryId,
            title: `Allocated to ${trimmedName}`,
            isReversed: false,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      } else {
        tx.insert(categories)
          .values({
            id: categoryId,
            name: trimmedName,
            colour: input.colour ?? null,
            icon: input.icon ?? null,
            isArchived: false,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }

      return categoryId;
    });
  }

  archiveCategory(categoryId: string): void {
    const now = nowIso();
    this.db.transaction((tx) => {
      const cat = tx.select().from(categories).where(eq(categories.id, categoryId)).get();
      if (!cat) {
        throw new DomainError('CATEGORY_NOT_FOUND', 'Category not found.');
      }
      const bal = computeCategoryBalance(categoryId, tx.select().from(ledgerEntries).all());
      if (bal.remainingPaise > 0) {
        throw new DomainError(
          'CATEGORY_HAS_BALANCE',
          'Return remaining category balance to Main Money before archiving.',
        );
      }
      tx.update(categories)
        .set({ isArchived: true, updatedAt: now })
        .where(eq(categories.id, categoryId))
        .run();
    });
  }

  /**
   * Renames an existing category.
   */
  renameCategory(categoryId: string, name: string): void {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new DomainError('VALIDATION_ERROR', 'Category name is required.');
    }
    const now = nowIso();
    this.db.transaction((tx) => {
      const cat = tx.select().from(categories).where(eq(categories.id, categoryId)).get();
      if (!cat) {
        throw new DomainError('CATEGORY_NOT_FOUND', 'Category not found.');
      }
      tx.update(categories)
        .set({ name: trimmed, updatedAt: now })
        .where(eq(categories.id, categoryId))
        .run();
    });
  }

  /**
   * Deletes an unused category, or archives a used category after returning any
   * remaining balance to Main Money so historical ledger entries stay intact.
   */
  deleteCategory(categoryId: string): { archived: boolean; returnedPaise: Paise } {
    const now = nowIso();
    return this.db.transaction((tx) => {
      const cat = tx.select().from(categories).where(eq(categories.id, categoryId)).get();
      if (!cat) {
        throw new DomainError('CATEGORY_NOT_FOUND', 'Category not found.');
      }

      const allEntries = tx.select().from(ledgerEntries).all();
      const bal = computeCategoryBalance(categoryId, allEntries, this.getMainCutoff());
      const returnedPaise = bal.remainingPaise;

      if (returnedPaise > 0) {
        tx.insert(ledgerEntries)
          .values({
            id: generateId('led'),
            entryType: 'CATEGORY_RETURNED',
            amountPaise: returnedPaise,
            occurredAt: now,
            categoryId,
            title: `Returned from ${cat.name}`,
            note: 'Returned on category delete',
            isReversed: false,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }

      const hasEntries =
        returnedPaise > 0 || allEntries.some((entry) => entry.categoryId === categoryId);

      if (hasEntries) {
        tx.update(categories)
          .set({ isArchived: true, updatedAt: now })
          .where(eq(categories.id, categoryId))
          .run();
      } else {
        tx.delete(categories).where(eq(categories.id, categoryId)).run();
      }

      return { archived: hasEntries, returnedPaise };
    });
  }

  carrySavedMonthToMain(month: YearMonth): string {
    const now = nowIso();
    const id = generateId('led');
    const carryKey = `CARRY_SAVED:${month}`;

    this.db.transaction((tx) => {
      const allEntries = tx.select().from(ledgerEntries).all();
      const alreadyAdded = allEntries.some(
        (e) => !e.isReversed && e.relatedEntryId === carryKey,
      );
      if (alreadyAdded) {
        throw new DomainError(
          'VALIDATION_ERROR',
          'Savings for this month were already added to Main Money.',
        );
      }
      const savedPaise = this.options?.manualPriorCarryOver
        ? computeMonthCumulativeSavedPaise(month, allEntries)
        : computeMonthlySummaryFromLedger(month, allEntries).savedPaise;
      if (savedPaise <= 0) {
        throw new DomainError(
          'VALIDATION_ERROR',
          'No positive savings to add from this month.',
        );
      }

      tx.insert(ledgerEntries)
        .values({
          id,
          entryType: 'MONEY_ADDED',
          amountPaise: savedPaise,
          occurredAt: now,
          relatedEntryId: carryKey,
          title: `Saved from ${formatYearMonth(month)}`,
          note: `Carried over from ${month}`,
          isReversed: false,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    });

    return id;
  }

  addMoney(input: { amountPaise: Paise; occurredAt?: ISODateTime; note?: string }): string {
    const amt = positivePaise(input.amountPaise);
    const now = nowIso();
    const id = generateId('led');

    this.db
      .insert(ledgerEntries)
      .values({
        id,
        entryType: 'MONEY_ADDED',
        amountPaise: amt,
        occurredAt: input.occurredAt ?? now,
        note: input.note ?? null,
        isReversed: false,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    return id;
  }

  removeMoney(input: { amountPaise: Paise; reason: string; occurredAt?: ISODateTime }): string {
    const amt = positivePaise(input.amountPaise);
    const reason = input.reason.trim();
    if (!reason) {
      throw new DomainError('VALIDATION_ERROR', 'Reason is required when removing money.');
    }

    const now = nowIso();
    const id = generateId('led');

    return this.db.transaction((tx) => {
      const balances = computeBalancesFromLedger(tx.select().from(ledgerEntries).all());
      if (balances.mainMoneyPaise < amt) {
        throw new DomainError('INSUFFICIENT_MAIN_BALANCE', 'Insufficient Main Money balance.');
      }

      tx.insert(ledgerEntries)
        .values({
          id,
          entryType: 'MONEY_REMOVED',
          amountPaise: amt,
          occurredAt: input.occurredAt ?? now,
          note: reason,
          isReversed: false,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      return id;
    });
  }

  allocateToCategory(input: {
    categoryId: string;
    amountPaise: Paise;
    isTopUp?: boolean;
    occurredAt?: ISODateTime;
  }): string {
    const amt = positivePaise(input.amountPaise);
    const now = nowIso();
    const id = generateId('led');

    return this.db.transaction((tx) => {
      const cat = tx.select().from(categories).where(eq(categories.id, input.categoryId)).get();
      if (!cat) throw new DomainError('CATEGORY_NOT_FOUND', 'Category not found.');
      if (cat.isArchived) throw new DomainError('CATEGORY_ARCHIVED', 'Category is archived.');

      const balances = computeBalancesFromLedger(tx.select().from(ledgerEntries).all());
      if (balances.mainMoneyPaise < amt) {
        throw new DomainError(
          'INSUFFICIENT_MAIN_BALANCE',
          'Insufficient Main Money for category allocation.',
        );
      }

      tx.insert(ledgerEntries)
        .values({
          id,
          entryType: input.isTopUp ? 'CATEGORY_TOP_UP' : 'CATEGORY_ALLOCATED',
          amountPaise: amt,
          occurredAt: input.occurredAt ?? now,
          categoryId: input.categoryId,
          title: `${input.isTopUp ? 'Top-up' : 'Allocated'} to ${cat.name}`,
          isReversed: false,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      return id;
    });
  }

  returnFromCategory(input: {
    categoryId: string;
    amountPaise: Paise;
    occurredAt?: ISODateTime;
  }): string {
    const amt = positivePaise(input.amountPaise);
    const now = nowIso();
    const id = generateId('led');

    return this.db.transaction((tx) => {
      const cat = tx.select().from(categories).where(eq(categories.id, input.categoryId)).get();
      if (!cat) throw new DomainError('CATEGORY_NOT_FOUND', 'Category not found.');

      const allEntries = tx.select().from(ledgerEntries).all();
      const catBal = computeCategoryBalance(
        input.categoryId,
        allEntries,
        this.getMainCutoff(input.occurredAt),
      );
      if (catBal.remainingPaise < amt) {
        throw new DomainError(
          'INSUFFICIENT_CATEGORY_BALANCE',
          'Insufficient category balance to return to Main Money.',
        );
      }

      tx.insert(ledgerEntries)
        .values({
          id,
          entryType: 'CATEGORY_RETURNED',
          amountPaise: amt,
          occurredAt: input.occurredAt ?? now,
          categoryId: input.categoryId,
          title: `Returned from ${cat.name}`,
          isReversed: false,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      return id;
    });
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
    const now = nowIso();
    const id = generateId('led');

    return this.db.transaction((tx) => {
      const allEntries = tx.select().from(ledgerEntries).all();

      if (input.categoryId !== null) {
        const cat = tx.select().from(categories).where(eq(categories.id, input.categoryId)).get();
        if (!cat) throw new DomainError('CATEGORY_NOT_FOUND', 'Category not found.');
        if (cat.isArchived) throw new DomainError('CATEGORY_ARCHIVED', 'Category is archived.');

        const catBal = computeCategoryBalance(
          input.categoryId,
          allEntries,
          this.getMainCutoff(input.occurredAt),
        );
        if (catBal.remainingPaise < amt) {
          throw new DomainError(
            'INSUFFICIENT_CATEGORY_BALANCE',
            'Insufficient category balance for this expense.',
          );
        }
      } else {
        const balances = computeBalancesFromLedger(
          allEntries,
          [],
          [],
          0,
          this.getMainCutoff(input.occurredAt),
        );
        if (balances.mainMoneyPaise < amt) {
          throw new DomainError(
            'INSUFFICIENT_MAIN_BALANCE',
            'Insufficient Main Money balance for direct expense.',
          );
        }
      }

      tx.insert(ledgerEntries)
        .values({
          id,
          entryType: 'EXPENSE',
          amountPaise: amt,
          occurredAt: input.occurredAt ?? now,
          categoryId: input.categoryId,
          title: input.title ?? null,
          merchant: input.merchant ?? null,
          note: input.note ?? null,
          isReversed: false,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      return id;
    });
  }

  reverseEntry(entryId: string, reason: string): string {
    const cleanReason = reason.trim();
    if (!cleanReason) {
      throw new DomainError('VALIDATION_ERROR', 'Reversal reason is required.');
    }
    const now = nowIso();
    const correctionId = generateId('cor');

    return this.db.transaction((tx) => {
      const entry = tx.select().from(ledgerEntries).where(eq(ledgerEntries.id, entryId)).get();
      if (!entry) throw new DomainError('ENTRY_NOT_FOUND', 'Ledger entry not found.');
      if (entry.isReversed) {
        throw new DomainError('ENTRY_ALREADY_REVERSED', 'Ledger entry is already reversed.');
      }

      // Simulate reversal to ensure no balance goes negative
      const allEntries = tx.select().from(ledgerEntries).all();
      const simulated = allEntries.map((e) => (e.id === entryId ? { ...e, isReversed: true } : e));
      const simBal = computeBalancesFromLedger(simulated);
      if (simBal.mainMoneyPaise < 0) {
        throw new DomainError(
          'INSUFFICIENT_MAIN_BALANCE',
          'Reversing this entry would make Main Money negative.',
        );
      }
      if (entry.categoryId !== null) {
        const simCat = computeCategoryBalance(entry.categoryId, simulated);
        if (simCat.remainingPaise < 0) {
          throw new DomainError(
            'INSUFFICIENT_CATEGORY_BALANCE',
            'Reversing this entry would make Category balance negative.',
          );
        }
      }

      tx.update(ledgerEntries)
        .set({ isReversed: true, updatedAt: now })
        .where(eq(ledgerEntries.id, entryId))
        .run();

      tx.insert(ledgerEntries)
        .values({
          id: correctionId,
          entryType: 'CORRECTION',
          amountPaise: entry.amountPaise,
          occurredAt: now,
          categoryId: entry.categoryId,
          friendId: entry.friendId,
          loanId: entry.loanId,
          relatedEntryId: entryId,
          title: `Reversal of ${entry.entryType}`,
          note: cleanReason,
          isReversed: false,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      return correctionId;
    });
  }

  reconcile(): { ok: boolean; discrepancyPaise: Paise } {
    const allEntries = this.db.select().from(ledgerEntries).all();
    const allCats = this.db.select().from(categories).all();
    const allLoans = this.db.select().from(loans).all();
    const allRepayments = this.db.select().from(loanRepayments).all();

    const balances = computeBalancesFromLedger(allEntries, allLoans, allRepayments);

    let sumCategoryBalances = 0;
    for (const cat of allCats) {
      const catBal = computeCategoryBalance(cat.id, allEntries);
      if (catBal.remainingPaise < 0) {
        return { ok: false, discrepancyPaise: catBal.remainingPaise };
      }
      sumCategoryBalances += catBal.remainingPaise;
    }

    const discrepancy = balances.totalCategoryPaise - sumCategoryBalances;
    const ok =
      discrepancy === 0 &&
      balances.mainMoneyPaise >= 0 &&
      balances.outstandingReceivablesPaise >= 0;

    return { ok, discrepancyPaise: asPaise(discrepancy) };
  }
}
