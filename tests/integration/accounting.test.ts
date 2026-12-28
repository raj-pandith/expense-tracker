import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppDatabase } from '../../src/data/db/client';
import { initializeDatabaseSchema } from '../../src/data/db/migrate';
import * as schema from '../../src/data/db/schema';
import { LedgerService } from '../../src/domain/services/ledgerService';
import { LendingService } from '../../src/domain/services/lendingService';
import { inrToPaise, positivePaise } from '../../src/utils/money';

function createTestDb(): AppDatabase {
  const sqlite = new Database(':memory:');
  initializeDatabaseSchema(sqlite);
  return drizzle(sqlite, { schema }) as unknown as AppDatabase;
}

describe('Accounting & LedgerService (SQLite Integration)', () => {
  let db: AppDatabase;
  let ledger: LedgerService;
  let lending: LendingService;

  beforeEach(() => {
    db = createTestDb();
    ledger = new LedgerService(db);
    lending = new LendingService(db);
  });

  it('handles add money, category allocation, category expense, direct main expense, and return', () => {
    // 1. Add ₹20,000
    ledger.addMoney({ amountPaise: inrToPaise('20000'), occurredAt: '2026-11-05T10:00:00.000' });
    expect(ledger.getBalances().mainMoneyPaise).toBe(2000000);

    // 2. Allocate ₹5,000 to Food
    const foodId = ledger.createCategory({
      name: 'Food',
      initialAllocationPaise: inrToPaise('5000'),
      occurredAt: '2026-11-06T10:00:00.000',
    });
    let bal = ledger.getBalances();
    expect(bal.mainMoneyPaise).toBe(1500000);
    expect(bal.totalCategoryPaise).toBe(500000);
    expect(bal.totalAvailableCashPaise).toBe(2000000);

    // 3. Spend ₹1,000 from Food
    ledger.recordExpense({
      amountPaise: inrToPaise('1000'),
      categoryId: foodId,
      occurredAt: '2026-11-07T12:30:00.000',
      title: 'Groceries',
    });
    bal = ledger.getBalances();
    expect(bal.totalCategoryPaise).toBe(400000);
    expect(bal.totalAvailableCashPaise).toBe(1900000);

    // 4. Direct expense ₹500 from Main Money (categoryId = null)
    ledger.recordExpense({
      amountPaise: inrToPaise('500'),
      categoryId: null,
      occurredAt: '2026-11-08T09:00:00.000',
      title: 'Cash misc',
    });
    bal = ledger.getBalances();
    expect(bal.mainMoneyPaise).toBe(1450000);
    expect(bal.totalAvailableCashPaise).toBe(1850000);

    // 5. Return ₹500 from Food to Main Money
    ledger.returnFromCategory({
      categoryId: foodId,
      amountPaise: inrToPaise('500'),
      occurredAt: '2026-11-09T18:00:00.000',
    });
    bal = ledger.getBalances();
    expect(bal.mainMoneyPaise).toBe(1500000);
    expect(bal.totalCategoryPaise).toBe(350000);
    expect(bal.totalAvailableCashPaise).toBe(1850000);
    expect(ledger.reconcile()).toEqual({ ok: true, discrepancyPaise: 0 });
  });

  it('blocks negative balances on expenses, allocations, and removals', () => {
    ledger.addMoney({ amountPaise: inrToPaise('1000'), occurredAt: '2026-11-01T10:00:00.000' });
    const foodId = ledger.createCategory({
      name: 'Food',
      initialAllocationPaise: inrToPaise('400'),
      occurredAt: '2026-11-01T10:05:00.000',
    });

    // Category expense > category balance (400)
    expect(() =>
      ledger.recordExpense({ amountPaise: inrToPaise('401'), categoryId: foodId }),
    ).toThrow(/Insufficient category balance/);

    // Direct main expense > main balance (600)
    expect(() =>
      ledger.recordExpense({ amountPaise: inrToPaise('601'), categoryId: null }),
    ).toThrow(/Insufficient Main Money/);

    // Allocation > main balance (600)
    expect(() =>
      ledger.allocateToCategory({ categoryId: foodId, amountPaise: inrToPaise('601') }),
    ).toThrow(/Insufficient Main Money/);

    // Removal > main balance (600)
    expect(() =>
      ledger.removeMoney({ amountPaise: inrToPaise('601'), reason: 'ATM' }),
    ).toThrow(/Insufficient Main Money/);
  });

  it('reverses expenses with audit trail and preserves reconciliation', () => {
    ledger.addMoney({ amountPaise: inrToPaise('5000'), occurredAt: '2026-11-01T10:00:00.000' });
    const expId = ledger.recordExpense({
      amountPaise: inrToPaise('1200'),
      categoryId: null,
      occurredAt: '2026-11-02T10:00:00.000',
      title: 'Wrong entry',
    });
    expect(ledger.getBalances().mainMoneyPaise).toBe(380000);

    ledger.reverseEntry(expId, 'Duplicate entry');
    expect(ledger.getBalances().mainMoneyPaise).toBe(500000);
    expect(() => ledger.reverseEntry(expId, 'Again')).toThrow(/already reversed/);
    expect(ledger.reconcile()).toEqual({ ok: true, discrepancyPaise: 0 });
  });

  it('calculates monthly summary, negative savings, and historical month-end balances accurately', () => {
    // Nov: Add 20,000, Spend 15,000 -> Saved 5,000, Month-end 5,000
    ledger.addMoney({ amountPaise: inrToPaise('20000'), occurredAt: '2026-11-01T00:00:00.000' });
    const foodId = ledger.createCategory({
      name: 'Food',
      initialAllocationPaise: inrToPaise('18000'),
      occurredAt: '2026-11-02T10:00:00.000',
    });
    ledger.recordExpense({
      amountPaise: inrToPaise('15000'),
      categoryId: foodId,
      occurredAt: '2026-11-30T23:59:59.000',
    });

    // Dec: Add 1,000, Spend 3,000 -> Saved -2,000, Month-end 3,000
    ledger.addMoney({ amountPaise: inrToPaise('1000'), occurredAt: '2026-12-01T00:00:00.000' });
    ledger.recordExpense({
      amountPaise: inrToPaise('3000'),
      categoryId: foodId,
      occurredAt: '2026-12-10T12:00:00.000',
    });

    const nov = ledger.getMonthlySummary('2026-11');
    expect(nov.addedPaise).toBe(2000000);
    expect(nov.spentPaise).toBe(1500000);
    expect(nov.savedPaise).toBe(500000);
    expect(nov.monthEndAvailablePaise).toBe(500000); // Not December's 3,000!

    const dec = ledger.getMonthlySummary('2026-12');
    expect(dec.addedPaise).toBe(100000);
    expect(dec.spentPaise).toBe(300000);
    expect(dec.savedPaise).toBe(-200000);
    expect(dec.monthEndAvailablePaise).toBe(300000);

    expect(ledger.getCumulativeSavedPaise()).toBe(300000);
    expect(ledger.getCumulativeSavedPaise('2026-12')).toBe(500000);
  });

  it('handles friend lending, partial/full repayments, overdue status, and savings isolation', () => {
    ledger.addMoney({ amountPaise: inrToPaise('10000'), occurredAt: '2026-11-01T10:00:00.000' });
    const friendId = lending.addFriend({ displayName: 'Aarav' });

    const loanId = lending.createLoan({
      friendId,
      principalPaise: inrToPaise('3000'),
      lentAt: '2026-11-05T10:00:00.000',
      dueAt: '2026-11-10T00:00:00.000',
    });

    let bal = ledger.getBalances();
    expect(bal.mainMoneyPaise).toBe(700000);
    expect(bal.outstandingReceivablesPaise).toBe(300000);
    expect(bal.totalNetPositionPaise).toBe(1000000);

    // Lending must NOT reduce monthly savings
    expect(ledger.getMonthlySummary('2026-11').savedPaise).toBe(1000000);

    // Partial repayment
    lending.recordRepayment({
      loanId,
      amountPaise: inrToPaise('1000'),
      paidAt: '2026-11-08T10:00:00.000',
    });
    expect(lending.listLoans('2026-11-09T10:00:00.000')[0].status).toBe('PARTIALLY_REPAID');
    expect(lending.listLoans('2026-11-12T10:00:00.000')[0].status).toBe('OVERDUE');

    // Over-repayment rejected
    expect(() =>
      lending.recordRepayment({ loanId, amountPaise: inrToPaise('2001') }),
    ).toThrow(/exceeds outstanding/);

    // Full repayment
    lending.recordRepayment({
      loanId,
      amountPaise: inrToPaise('2000'),
      paidAt: '2026-12-02T10:00:00.000',
    });
    expect(lending.listLoans('2026-12-03T10:00:00.000')[0].status).toBe('REPAID');

    // Repayment in Dec must NOT count as new income in Dec savings
    expect(ledger.getMonthlySummary('2026-12').savedPaise).toBe(0);
    expect(ledger.getBalances().mainMoneyPaise).toBe(1000000);
    expect(ledger.getBalances().outstandingReceivablesPaise).toBe(0);
    expect(ledger.reconcile()).toEqual({ ok: true, discrepancyPaise: 0 });
  });

  it('maintains reconciliation across randomized operation sequences', () => {
    ledger.addMoney({ amountPaise: positivePaise(5000000), occurredAt: '2026-11-01T00:00:00.000' });
    const c1 = ledger.createCategory({ name: 'Food', initialAllocationPaise: positivePaise(1000000) });
    const c2 = ledger.createCategory({ name: 'Travel', initialAllocationPaise: positivePaise(1000000) });

    const cats = [c1, c2];
    for (let i = 0; i < 40; i++) {
      const cat = cats[i % 2];
      try {
        if (i % 4 === 0) ledger.addMoney({ amountPaise: positivePaise(25000) });
        else if (i % 4 === 1) ledger.allocateToCategory({ categoryId: cat, amountPaise: positivePaise(15000), isTopUp: true });
        else if (i % 4 === 2) ledger.recordExpense({ amountPaise: positivePaise(12000), categoryId: cat });
        else ledger.returnFromCategory({ categoryId: cat, amountPaise: positivePaise(5000) });
      } catch {
        // Expected when balance guard blocks an operation
      }
    }

    expect(ledger.reconcile()).toEqual({ ok: true, discrepancyPaise: 0 });
  });

  it('deletes unused categories and archives used categories after returning remaining balance', () => {
    ledger.addMoney({ amountPaise: inrToPaise('1000'), occurredAt: '2026-11-01T10:00:00.000' });

    const unusedId = ledger.createCategory({ name: 'Unused' });
    const unusedRes = ledger.deleteCategory(unusedId);
    expect(unusedRes).toEqual({ archived: false, returnedPaise: 0 });
    expect(ledger.listCategoryBalances(true).some((c) => c.categoryId === unusedId)).toBe(false);

    const foodId = ledger.createCategory({
      name: 'Food',
      initialAllocationPaise: inrToPaise('600'),
      occurredAt: '2026-11-01T10:05:00.000',
    });
    ledger.recordExpense({
      amountPaise: inrToPaise('250'),
      categoryId: foodId,
      occurredAt: '2026-11-02T10:00:00.000',
    });

    const usedRes = ledger.deleteCategory(foodId);
    expect(usedRes).toEqual({ archived: true, returnedPaise: inrToPaise('350') });
    expect(ledger.listCategoryBalances(false).some((c) => c.categoryId === foodId)).toBe(false);
    expect(ledger.listCategoryBalances(true).find((c) => c.categoryId === foodId)?.isArchived).toBe(true);
    expect(ledger.getBalances().mainMoneyPaise).toBe(inrToPaise('750'));
    expect(ledger.reconcile()).toEqual({ ok: true, discrepancyPaise: 0 });

    expect(() => ledger.deleteCategory('cat_missing')).toThrow(/Category not found/);
  });

  it('renames categories and validates non-empty names', () => {
    const catId = ledger.createCategory({ name: 'Groceries' });
    ledger.renameCategory(catId, '  Fresh Food  ');
    expect(ledger.listCategoryBalances().find((c) => c.categoryId === catId)?.name).toBe(
      'Fresh Food',
    );
    expect(() => ledger.renameCategory(catId, '   ')).toThrow(/Category name is required/);
    expect(() => ledger.renameCategory('cat_missing', 'Other')).toThrow(/Category not found/);
  });

  it('deletes only fully repaid loans and keeps main money intact', () => {
    ledger.addMoney({ amountPaise: inrToPaise('2000'), occurredAt: '2026-11-01T10:00:00.000' });
    const friendId = lending.addFriend({ displayName: 'Riya' });
    const loanId = lending.createLoan({
      friendId,
      principalPaise: inrToPaise('500'),
      lentAt: '2026-11-02T10:00:00.000',
    });

    expect(() => lending.deleteRepaidLoan(loanId)).toThrow(/Only fully repaid loans/);

    lending.recordRepayment({
      loanId,
      amountPaise: inrToPaise('500'),
      paidAt: '2026-11-05T10:00:00.000',
    });
    lending.deleteRepaidLoan(loanId);

    // Recent repayment (< 1 week) cannot be deleted yet
    const recentLoanId = lending.createLoan({
      friendId,
      principalPaise: inrToPaise('300'),
      lentAt: new Date().toISOString(),
    });
    lending.recordRepayment({
      loanId: recentLoanId,
      amountPaise: inrToPaise('300'),
      paidAt: new Date().toISOString(),
    });
    expect(() => lending.deleteRepaidLoan(recentLoanId)).toThrow(/1 week/);

    expect(lending.listLoans()).toHaveLength(1);
    expect(ledger.getBalances().mainMoneyPaise).toBe(inrToPaise('2000'));
    expect(ledger.reconcile()).toEqual({ ok: true, discrepancyPaise: 0 });
  });

  it('carries prior-month savings to Main Money only when explicitly requested', () => {
    const manualLedger = new LedgerService(db, { manualPriorCarryOver: true });
    manualLedger.addMoney({
      amountPaise: inrToPaise('5000'),
      occurredAt: '2025-01-10T10:00:00.000',
    });
    manualLedger.createCategory({
      name: 'Food',
      initialAllocationPaise: inrToPaise('2000'),
      occurredAt: '2025-01-11T10:00:00.000',
    });

    // Prior month is excluded from Main Money and category left balance resets in new month
    expect(manualLedger.getBalances().mainMoneyPaise).toBe(0);
    expect(manualLedger.listCategoryBalances()[0].remainingPaise).toBe(0);

    manualLedger.carrySavedMonthToMain('2025-01');
    expect(manualLedger.getBalances().mainMoneyPaise).toBe(inrToPaise('5000'));

    expect(() => manualLedger.carrySavedMonthToMain('2025-01')).toThrow(/already added/);
  });
});

