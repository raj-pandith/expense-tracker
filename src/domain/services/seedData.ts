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
  const oldDate = new Date(curYear - 1, curMonth - 2, 1);
  const oldYear = oldDate.getFullYear();
  const oldMonth = oldDate.getMonth();
  const todayDay = now.getDate();

  // 2024 seed data (for >12 month outdated cleanup demonstration)
  store.addMoney({
    amountPaise: inrToPaise('10000'),
    occurredAt: isoAtDay(2024, 5, 1, 9),
    note: '2024 income',
  });
  const homeloanId = store.createCategory({
    name: 'Homeloan',
    initialAllocationPaise: inrToPaise('8000'),
    occurredAt: isoAtDay(2024, 5, 2, 10),
  });
  store.recordExpense({
    amountPaise: inrToPaise('5000'),
    categoryId: homeloanId,
    occurredAt: isoAtDay(2024, 5, 10, 11),
    title: '2024 Home Loan EMI',
    merchant: 'Bank',
  });

  // 2025 seed data (also >1 year old for cleanup testing)
  store.addMoney({
    amountPaise: inrToPaise('12000'),
    occurredAt: isoAtDay(2025, 5, 1, 9),
    note: 'June 2025 income',
  });
  store.addMoney({
    amountPaise: inrToPaise('5000'),
    occurredAt: isoAtDay(oldYear, oldMonth, 1, 9),
    note: 'Old year income',
  });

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

  // 2025 category allocations & expenses
  store.allocateToCategory({
    categoryId: foodId,
    amountPaise: inrToPaise('4000'),
    isTopUp: true,
    occurredAt: isoAtDay(2025, 5, 3, 10),
  });
  store.recordExpense({
    amountPaise: inrToPaise('2100'),
    categoryId: foodId,
    occurredAt: isoAtDay(2025, 5, 14, 13),
    title: '2025 groceries',
    merchant: 'SuperMart',
  });
  store.allocateToCategory({
    categoryId: travelId,
    amountPaise: inrToPaise('2500'),
    isTopUp: true,
    occurredAt: isoAtDay(2025, 5, 4, 11),
  });
  store.recordExpense({
    amountPaise: inrToPaise('900'),
    categoryId: travelId,
    occurredAt: isoAtDay(2025, 5, 19, 17),
    title: '2025 train ticket',
    merchant: 'Railways',
  });
  store.allocateToCategory({
    categoryId: foodId,
    amountPaise: inrToPaise('2000'),
    isTopUp: true,
    occurredAt: isoAtDay(oldYear, oldMonth, 2, 10),
  });
  store.recordExpense({
    amountPaise: inrToPaise('1250'),
    categoryId: foodId,
    occurredAt: isoAtDay(oldYear, oldMonth, 10, 14),
    title: 'Old groceries',
    merchant: 'Old Mart',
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

  // Friends & loans (one 2025 loan, one active partial loan, one fully repaid loan)
  const karanId = store.addFriend({ displayName: 'Karan' });
  store.createLoan({
    friendId: karanId,
    principalPaise: inrToPaise('1500'),
    lentAt: isoAtDay(2025, 5, 15, 14),
    note: '2025 bike repair',
  });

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
