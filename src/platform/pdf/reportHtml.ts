import { LedgerEntryView } from '../../domain/store';
import { CategoryBalance, MonthlySummary, YearMonth } from '../../domain/types';
import { formatYearMonth } from '../../utils/date';
import { formatInr } from '../../utils/money';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildMonthlyReportHtml(input: {
  month: YearMonth;
  summary: MonthlySummary;
  categories: CategoryBalance[];
  entries: LedgerEntryView[];
  generatedAt?: string;
}): string {
  const generated = input.generatedAt ?? new Date().toISOString().slice(0, 16).replace('T', ' ');
  const expenses = input.entries.filter((e) => !e.isReversed && e.entryType === 'EXPENSE');

  const categoryRows = input.categories
    .map(
      (c) => `
      <tr>
        <td>${escapeHtml(c.name)}</td>
        <td class="num">${formatInr(c.allocatedPaise)}</td>
        <td class="num">${formatInr(c.spentPaise)}</td>
        <td class="num">${formatInr(c.remainingPaise)}</td>
      </tr>`,
    )
    .join('');

  const expenseRows = expenses
    .map(
      (e) => `
      <tr>
        <td>${escapeHtml(e.occurredAt.slice(0, 10))}</td>
        <td>${escapeHtml(e.title || e.categoryName || 'Direct Main Expense')}</td>
        <td>${escapeHtml(e.categoryName || 'Main Money')}</td>
        <td class="num">${formatInr(e.amountPaise)}</td>
      </tr>`,
    )
    .join('');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; color: #18181b; padding: 24px; }
    h1 { font-size: 20px; margin-bottom: 4px; }
    .meta { color: #57534e; font-size: 12px; margin-bottom: 16px; }
    .grid { display: flex; gap: 12px; margin-bottom: 20px; }
    .card { flex: 1; border: 1px solid #e7e2d8; border-radius: 8px; padding: 10px; }
    .card-label { font-size: 11px; color: #78716c; }
    .card-val { font-size: 15px; font-weight: 700; margin-top: 4px; }
    h2 { font-size: 15px; margin-top: 20px; margin-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e7e2d8; padding: 6px 4px; text-align: left; }
    th { color: #57534e; font-weight: 600; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
  </style>
</head>
<body>
  <h1>Expense Tracker Report — ${escapeHtml(formatYearMonth(input.month))}</h1>
  <div class="meta">Currency: INR (₹) · Generated: ${escapeHtml(generated)}</div>

  <div class="grid">
    <div class="card"><div class="card-label">Added</div><div class="card-val">${formatInr(input.summary.addedPaise)}</div></div>
    <div class="card"><div class="card-label">Spent</div><div class="card-val">${formatInr(input.summary.spentPaise)}</div></div>
    <div class="card"><div class="card-label">Saved</div><div class="card-val">${formatInr(input.summary.savedPaise)}</div></div>
    <div class="card"><div class="card-label">Month-End Cash</div><div class="card-val">${formatInr(input.summary.monthEndAvailablePaise)}</div></div>
  </div>

  <h2>Categories</h2>
  <table>
    <thead><tr><th>Name</th><th class="num">Allocated</th><th class="num">Spent</th><th class="num">Remaining</th></tr></thead>
    <tbody>${categoryRows || '<tr><td colspan="4">No categories</td></tr>'}</tbody>
  </table>

  <h2>Expenses (${expenses.length})</h2>
  <table>
    <thead><tr><th>Date</th><th>Title</th><th>Source</th><th class="num">Amount</th></tr></thead>
    <tbody>${expenseRows || '<tr><td colspan="4">No expenses recorded</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}
