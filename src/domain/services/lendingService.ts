import { eq } from 'drizzle-orm';
import { AppDatabase } from '../../data/db/client';
import { friends, ledgerEntries, loanRepayments, loans } from '../../data/db/schema';
import { computeBalancesFromLedger, computeLoanStatus } from '../calculations/balances';
import { DomainError, ISODateTime, LoanSummary, Paise } from '../types';
import { nowIso } from '../../utils/date';
import { asPaise, positivePaise } from '../../utils/money';
import { generateId } from '../../utils/id';

export class LendingService {
  constructor(private readonly db: AppDatabase) {}

  addFriend(input: { displayName: string; phone?: string; note?: string }): string {
    const name = input.displayName.trim();
    if (!name) {
      throw new DomainError('VALIDATION_ERROR', 'Friend name is required.');
    }
    const now = nowIso();
    const id = generateId('frd');

    this.db
      .insert(friends)
      .values({
        id,
        displayName: name,
        phone: input.phone?.trim() || null,
        note: input.note?.trim() || null,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    return id;
  }

  createLoan(input: {
    friendId: string;
    principalPaise: Paise;
    lentAt?: ISODateTime;
    dueAt?: ISODateTime;
    note?: string;
  }): string {
    const principal = positivePaise(input.principalPaise);
    const now = nowIso();
    const lentAt = input.lentAt ?? now;
    const loanId = generateId('loan');
    const ledgerId = generateId('led');

    return this.db.transaction((tx) => {
      const friend = tx.select().from(friends).where(eq(friends.id, input.friendId)).get();
      if (!friend) {
        throw new DomainError('FRIEND_NOT_FOUND', 'Friend not found.');
      }

      const balances = computeBalancesFromLedger(tx.select().from(ledgerEntries).all());
      if (balances.mainMoneyPaise < principal) {
        throw new DomainError(
          'INSUFFICIENT_MAIN_BALANCE',
          'Insufficient Main Money balance to lend.',
        );
      }

      tx.insert(loans)
        .values({
          id: loanId,
          friendId: input.friendId,
          principalPaise: principal,
          lentAt,
          dueAt: input.dueAt ?? null,
          note: input.note ?? null,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      tx.insert(ledgerEntries)
        .values({
          id: ledgerId,
          entryType: 'FRIEND_LOAN',
          amountPaise: principal,
          occurredAt: lentAt,
          friendId: input.friendId,
          loanId,
          title: `Lent to ${friend.displayName}`,
          note: input.note ?? null,
          isReversed: false,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      return loanId;
    });
  }

  recordRepayment(input: {
    loanId: string;
    amountPaise: Paise;
    paidAt?: ISODateTime;
    note?: string;
  }): string {
    const amount = positivePaise(input.amountPaise);
    const now = nowIso();
    const paidAt = input.paidAt ?? now;
    const repaymentId = generateId('rep');
    const ledgerId = generateId('led');

    return this.db.transaction((tx) => {
      const loan = tx.select().from(loans).where(eq(loans.id, input.loanId)).get();
      if (!loan) {
        throw new DomainError('LOAN_NOT_FOUND', 'Loan not found.');
      }

      const existingReps = tx
        .select()
        .from(loanRepayments)
        .where(eq(loanRepayments.loanId, input.loanId))
        .all();

      const repaidSoFar = existingReps.reduce((sum, r) => sum + r.amountPaise, 0);
      const outstanding = loan.principalPaise - repaidSoFar;
      if (amount > outstanding) {
        throw new DomainError(
          'REPAYMENT_EXCEEDS_OUTSTANDING',
          'Repayment amount exceeds outstanding loan balance.',
        );
      }

      const friend = tx.select().from(friends).where(eq(friends.id, loan.friendId)).get();

      tx.insert(ledgerEntries)
        .values({
          id: ledgerId,
          entryType: 'FRIEND_REPAYMENT',
          amountPaise: amount,
          occurredAt: paidAt,
          friendId: loan.friendId,
          loanId: loan.id,
          title: `Repayment from ${friend?.displayName ?? 'Friend'}`,
          note: input.note ?? null,
          isReversed: false,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      tx.insert(loanRepayments)
        .values({
          id: repaymentId,
          loanId: loan.id,
          ledgerEntryId: ledgerId,
          amountPaise: amount,
          paidAt,
          note: input.note ?? null,
          createdAt: now,
        })
        .run();

      return repaymentId;
    });
  }

  deleteRepaidLoan(loanId: string): void {
    this.db.transaction((tx) => {
      const loan = tx.select().from(loans).where(eq(loans.id, loanId)).get();
      if (!loan) {
        throw new DomainError('LOAN_NOT_FOUND', 'Loan not found.');
      }

      const reps = tx
        .select()
        .from(loanRepayments)
        .where(eq(loanRepayments.loanId, loanId))
        .all();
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

      tx.delete(loanRepayments).where(eq(loanRepayments.loanId, loanId)).run();
      tx.delete(ledgerEntries).where(eq(ledgerEntries.loanId, loanId)).run();
      tx.delete(loans).where(eq(loans.id, loanId)).run();
    });
  }

  listLoans(now: ISODateTime = nowIso()): LoanSummary[] {
    const allLoans = this.db.select().from(loans).all();
    const allFriends = this.db.select().from(friends).all();
    const allReps = this.db.select().from(loanRepayments).all();

    const friendMap = new Map(allFriends.map((f) => [f.id, f.displayName]));
    const repMap = new Map<string, number>();
    const lastRepaidMap = new Map<string, string>();
    for (const r of allReps) {
      repMap.set(r.loanId, (repMap.get(r.loanId) ?? 0) + r.amountPaise);
      const prev = lastRepaidMap.get(r.loanId);
      if (!prev || r.paidAt > prev) {
        lastRepaidMap.set(r.loanId, r.paidAt);
      }
    }

    return allLoans.map((loan) => {
      const repaid = repMap.get(loan.id) ?? 0;
      const outstanding = loan.principalPaise - repaid;
      return {
        id: loan.id,
        friendId: loan.friendId,
        friendName: friendMap.get(loan.friendId) ?? 'Unknown',
        principalPaise: asPaise(loan.principalPaise),
        repaidPaise: asPaise(repaid),
        outstandingPaise: asPaise(outstanding),
        lentAt: loan.lentAt,
        dueAt: loan.dueAt,
        lastRepaidAt: lastRepaidMap.get(loan.id) ?? null,
        note: loan.note,
        status: computeLoanStatus(loan.principalPaise, repaid, loan.dueAt, now),
      };
    });
  }
}
