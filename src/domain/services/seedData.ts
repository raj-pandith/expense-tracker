import { IFinanceStore } from '../store';
import { inrToPaise } from '../../utils/money';

function isoAtDay(year: number, monthIdxZeroBased: number, day: number, hour = 10): string {
  const maxDay = new Date(year, monthIdxZeroBased + 1, 0).getDate();
  const clampedDay = Math.max(1, Math.min(day, maxDay));
  const y = String(year).padStart(4, '0');
  const m = String(monthIdxZeroBased + 1).padStart(2, '0');
  const d = String(clampedDay).padStart(2, '0');
  const h = String(hour).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:00:00.000`;
}

/**
 * Populates the store with a realistic multi-month sample dataset for testing.
 */
export function populateSeedData(store: IFinanceStore): void {
  store.resetAllData();

  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth();
  const prevDate = new Date(curYear, curMonth - 1, 1);
  const prevYear = prevDate.getFullYear();
  const prevMonth = prevDate.getMonth();
  const todayDay = now.getDate();

  // Previous month income, categories, and expenses
  store.addMoney({
    amountPaise: inrToPaise('15000'),
    occurredAt: isoAtDay(prevYear, prevMonth, 1, 9),
    note: 'Previous month income',
  });

  const foodId = store.createCategory({
    name: 'Food',
    initialAllocationPaise: inrToPaise('6000'),
    occurredAt: isoAtDay(prevYear, prevMonth, 2, 10),
  });
  const travelId = store.createCategory({
    name: 'Travel',
    initialAllocationPaise: inrToPaise('3000'),
    occurredAt: isoAtDay(prevYear, prevMonth, 2, 10),
  });
  const billsId = store.createCategory({
    name: 'Bills',
    initialAllocationPaise: inrToPaise('4000'),
    occurredAt: isoAtDay(prevYear, prevMonth, 2, 10),
  });

  store.recordExpense({
    amountPaise: inrToPaise('1850'),
    categoryId: foodId,
    occurredAt: isoAtDay(prevYear, prevMonth, 5, 13),
    title: 'Groceries',
    merchant: 'Fresh Mart',
  });
  store.recordExpense({
    amountPaise: inrToPaise('1200'),
    categoryId: travelId,
    occurredAt: isoAtDay(prevYear, prevMonth, 12, 18),
    title: 'Metro & Fuel',
    merchant: 'City Transit',
  });
  store.recordExpense({
    amountPaise: inrToPaise('2400'),
    categoryId: billsId,
    occurredAt: isoAtDay(prevYear, prevMonth, 18, 11),
    title: 'Internet & Power',
    merchant: 'FiberNet',
  });

  // Current month income, top-ups, and expenses
  store.addMoney({
    amountPaise: inrToPaise('20000'),
    occurredAt: isoAtDay(curYear, curMonth, 1, 9),
    note: 'Monthly salary',
  });
  store.allocateToCategory({
    categoryId: foodId,
    amountPaise: inrToPaise('3000'),
    isTopUp: true,
    occurredAt: isoAtDay(curYear, curMonth, 1, 10),
  });
  store.allocateToCategory({
    categoryId: travelId,
    amountPaise: inrToPaise('2000'),
    isTopUp: true,
    occurredAt: isoAtDay(curYear, curMonth, 1, 10),
  });

  store.recordExpense({
    amountPaise: inrToPaise('450'),
    categoryId: foodId,
    occurredAt: isoAtDay(curYear, curMonth, todayDay, 13),
    title: 'Lunch',
    merchant: 'Corner Cafe',
  });
  store.recordExpense({
    amountPaise: inrToPaise('320'),
    categoryId: travelId,
    occurredAt: isoAtDay(curYear, curMonth, Math.max(1, todayDay - 1), 17),
    title: 'Cab Ride',
    merchant: 'RideApp',
  });

  // Friends & loans (one active partial loan, one fully repaid loan)
  const aaravId = store.addFriend({ displayName: 'Aarav' });
  const aaravLoanId = store.createLoan({
    friendId: aaravId,
    principalPaise: inrToPaise('2500'),
    lentAt: isoAtDay(curYear, curMonth, Math.max(1, todayDay - 3), 15),
    note: 'Trip split',
  });
  store.recordRepayment({
    loanId: aaravLoanId,
    amountPaise: inrToPaise('1000'),
    paidAt: isoAtDay(curYear, curMonth, Math.max(1, todayDay - 1), 19),
  });

  const riyaId = store.addFriend({ displayName: 'Riya' });
  const riyaLoanId = store.createLoan({
    friendId: riyaId,
    principalPaise: inrToPaise('800'),
    lentAt: isoAtDay(prevYear, prevMonth, 20, 20),
    note: 'Dinner',
  });
  store.recordRepayment({
    loanId: riyaLoanId,
    amountPaise: inrToPaise('800'),
    paidAt: isoAtDay(curYear, curMonth, Math.max(1, todayDay - 2), 12),
  });
}
