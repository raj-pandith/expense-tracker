import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MonthCalendar } from '../../components/MonthCalendar';
import { useFinance } from '../../data/FinanceProvider';
import { YearMonth } from '../../domain/types';
import { elevation, palette, radii, spacing } from '../../theme/tokens';
import { formatInr } from '../../utils/money';

function shiftMonth(month: YearMonth, delta: number): YearMonth {
  const [y, m] = month.split('-').map((n) => Number.parseInt(n, 10));
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getCategoryProgressStyle(spent: number, allocated: number) {
  if (allocated <= 0) {
    return { pct: 0, color: palette.inkSubtle, label: 'Unallocated' };
  }
  const ratio = (spent / allocated) * 100;
  if (ratio >= 70) {
    return { pct: Math.min(100, ratio), color: palette.red, label: `${ratio.toFixed(0)}% used (High)` };
  }
  if (ratio >= 50) {
    return { pct: ratio, color: palette.amber, label: `${ratio.toFixed(0)}% used (Moderate)` };
  }
  return { pct: ratio, color: palette.green, label: `${ratio.toFixed(0)}% used (Healthy)` };
}

export function HomeScreen({
  onOpenNewCategory,
  onOpenTransactions,
  onOpenFriends,
}: {
  onOpenNewCategory: () => void;
  onOpenTransactions: (month: YearMonth) => void;
  onOpenFriends: () => void;
}) {
  const { store, version } = useFinance();
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentMonth = todayIso.slice(0, 7);

  const [selectedMonth, setSelectedMonth] = useState<YearMonth>(currentMonth);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const balances = useMemo(() => store.getBalances(), [store, version]);
  const summary = useMemo(() => store.getMonthlySummary(selectedMonth), [store, selectedMonth, version]);
  const cumulativeSaved = useMemo(() => store.getCumulativeSavedPaise(), [store, version]);
  const categories = useMemo(() => store.listCategoryBalances(), [store, version]);
  const loans = useMemo(() => store.listLoans(), [store, version]);
  const monthEntries = useMemo(
    () => store.listEntries({ month: selectedMonth }),
    [store, selectedMonth, version],
  );
  const todayExpenses = useMemo(
    () => store.listEntries({ datePrefix: todayIso }).filter((e) => !e.isReversed && e.entryType === 'EXPENSE'),
    [store, todayIso, version],
  );

  const expenseDates = useMemo(() => {
    const set = new Set<string>();
    for (const e of monthEntries) {
      if (!e.isReversed && e.entryType === 'EXPENSE') {
        set.add(e.occurredAt.slice(0, 10));
      }
    }
    return set;
  }, [monthEntries]);

  const selectedDateExpenses = useMemo(() => {
    if (!selectedDate) return [];
    return monthEntries.filter(
      (e) => !e.isReversed && e.entryType === 'EXPENSE' && e.occurredAt.startsWith(selectedDate),
    );
  }, [monthEntries, selectedDate]);

  const todayTotal = todayExpenses.reduce((s, e) => s + e.amountPaise, 0);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {/* Top Position Banner */}
      <View style={styles.heroCard}>
        <View style={styles.heroRow}>
          <View>
            <Text style={styles.heroLabel}>
              {selectedMonth === currentMonth ? 'Spent this month' : `Spent in ${selectedMonth}`}
            </Text>
            <Text style={styles.heroAmount}>{formatInr(summary.spentPaise)}</Text>
          </View>
          <View style={styles.heroRight}>
            <Text style={styles.heroLabel}>Main Money</Text>
            <Text style={styles.heroMain}>{formatInr(balances.mainMoneyPaise)}</Text>
          </View>
        </View>
        <View style={styles.heroDivider} />
        <View style={styles.heroSubRow}>
          <Text style={styles.subStat}>
            Available Cash: <Text style={styles.subStatStrong}>{formatInr(balances.totalAvailableCashPaise)}</Text>
          </Text>
          <Text style={styles.subStat}>
            Receivables: <Text style={styles.subStatStrong}>{formatInr(balances.outstandingReceivablesPaise)}</Text>
          </Text>
        </View>
      </View>

      {/* Section 1: Calendar & Monthly Summary */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{selectedMonth}</Text>
          <View style={styles.monthNav}>
            <Pressable
              onPress={() => {
                setSelectedMonth((m) => shiftMonth(m, -1));
                setSelectedDate(null);
              }}
              style={styles.navBtn}
            >
              <Text style={styles.navBtnText}>Prev</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setSelectedMonth(currentMonth);
                setSelectedDate(null);
              }}
              style={styles.navBtn}
            >
              <Text style={styles.navBtnText}>Today</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setSelectedMonth((m) => shiftMonth(m, 1));
                setSelectedDate(null);
              }}
              style={styles.navBtn}
            >
              <Text style={styles.navBtnText}>Next</Text>
            </Pressable>
          </View>
        </View>

        <MonthCalendar
          month={selectedMonth}
          selectedDate={selectedDate}
          expenseDates={expenseDates}
          todayIsoDate={todayIso}
          onSelectDate={setSelectedDate}
        />

        {selectedDate ? (
          <View style={styles.datePreview}>
            <Text style={styles.datePreviewTitle}>
              {selectedDate} · {selectedDateExpenses.length} expense(s)
            </Text>
            {selectedDateExpenses.map((e) => (
              <Text key={e.id} style={styles.datePreviewRow}>
                {e.title || e.categoryName || 'Direct Main Expense'} — {formatInr(e.amountPaise)}
              </Text>
            ))}
          </View>
        ) : null}

        <View style={styles.metricsGrid}>
          <View style={styles.metricCell}>
            <Text style={styles.metricLabel}>Added</Text>
            <Text style={styles.metricVal}>{formatInr(summary.addedPaise)}</Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={styles.metricLabel}>Spent</Text>
            <Text style={styles.metricVal}>{formatInr(summary.spentPaise)}</Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={styles.metricLabel}>Month-End Cash</Text>
            <Text style={styles.metricVal}>{formatInr(summary.monthEndAvailablePaise)}</Text>
          </View>
          <View style={styles.metricCell}>
            <Text style={styles.metricLabel}>Saved</Text>
            <Text
              style={[
                styles.metricVal,
                { color: summary.savedPaise < 0 ? palette.red : palette.green },
              ]}
            >
              {formatInr(summary.savedPaise)}
            </Text>
          </View>
        </View>

        <Pressable onPress={() => onOpenTransactions(selectedMonth)} style={styles.linkRow}>
          <Text style={styles.linkText}>View monthly spending details →</Text>
        </Pressable>
      </View>

      {/* Section 2: Categories */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Category Budgets</Text>
          <Pressable onPress={onOpenNewCategory} style={styles.smallActionBtn}>
            <Text style={styles.smallActionText}>+ Category</Text>
          </Pressable>
        </View>

        {categories.length === 0 ? (
          <Text style={styles.emptyText}>
            No categories yet. Create one or spend directly from Main Money.
          </Text>
        ) : (
          categories.map((cat) => {
            const prog = getCategoryProgressStyle(cat.spentPaise, cat.allocatedPaise);
            return (
              <View key={cat.categoryId} style={styles.catRow}>
                <View style={styles.catTop}>
                  <Text style={styles.catName}>{cat.name}</Text>
                  <Text style={styles.catRemaining}>{formatInr(cat.remainingPaise)} left</Text>
                </View>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${prog.pct}%`, backgroundColor: prog.color },
                    ]}
                  />
                </View>
                <View style={styles.catMeta}>
                  <Text style={styles.catMetaText}>
                    Spent {formatInr(cat.spentPaise)} of {formatInr(cat.allocatedPaise)}
                  </Text>
                  <Text style={[styles.catStatus, { color: prog.color }]}>{prog.label}</Text>
                </View>
              </View>
            );
          })
        )}
      </View>

      {/* Section 3: Friends / Receivables */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Friends & Lending</Text>
          <Pressable onPress={onOpenFriends} style={styles.smallActionBtn}>
            <Text style={styles.smallActionText}>Manage</Text>
          </Pressable>
        </View>
        <Text style={styles.subStat}>
          Outstanding receivable:{' '}
          <Text style={styles.subStatStrong}>{formatInr(balances.outstandingReceivablesPaise)}</Text>{' '}
          ({loans.filter((l) => l.outstandingPaise > 0).length} active)
        </Text>
      </View>

      {/* Section 4: Today's Spending */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Today&apos;s Spending</Text>
          <Text style={styles.subStatStrong}>{formatInr(todayTotal as never)}</Text>
        </View>
        {todayExpenses.length === 0 ? (
          <Text style={styles.emptyText}>No expenses recorded today.</Text>
        ) : (
          todayExpenses.slice(0, 5).map((e) => (
            <View key={e.id} style={styles.todayRow}>
              <Text style={styles.todayTitle}>
                {e.title || e.categoryName || 'Direct Main Expense'}
              </Text>
              <Text style={styles.todayAmt}>{formatInr(e.amountPaise)}</Text>
            </View>
          ))
        )}
      </View>

      {/* Section 5: Cumulative Savings */}
      <View style={[styles.section, { marginBottom: 96 }]}>
        <Text style={styles.sectionTitle}>Total Cumulative Savings</Text>
        <Text
          style={[
            styles.cumulativeAmt,
            { color: cumulativeSaved < 0 ? palette.red : palette.accent },
          ]}
        >
          {formatInr(cumulativeSaved)}
        </Text>
        <Text style={styles.emptyText}>
          Calculated strictly from ledger additions minus expenses and withdrawals.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: palette.canvas },
  content: { padding: spacing.lg, gap: spacing.lg },
  heroCard: {
    backgroundColor: palette.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: palette.border,
    ...elevation.card,
  },
  heroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  heroRight: { alignItems: 'flex-end' },
  heroLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: palette.inkSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  heroAmount: {
    fontSize: 32,
    fontWeight: '800',
    color: palette.ink,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.8,
    marginTop: 4,
  },
  heroMain: {
    fontSize: 20,
    fontWeight: '700',
    color: palette.accent,
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  heroDivider: {
    height: 1,
    backgroundColor: palette.border,
    marginVertical: spacing.md,
  },
  heroSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  subStat: { fontSize: 13, color: palette.inkMuted },
  subStatStrong: { fontWeight: '700', color: palette.ink, fontVariant: ['tabular-nums'] },
  section: {
    backgroundColor: palette.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: palette.border,
    ...elevation.card,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: palette.ink },
  monthNav: { flexDirection: 'row', gap: spacing.xs },
  navBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.canvas,
  },
  navBtnText: { fontSize: 12, fontWeight: '600', color: palette.ink },
  datePreview: {
    backgroundColor: palette.surfaceMuted,
    padding: spacing.sm,
    borderRadius: radii.sm,
    marginTop: spacing.sm,
  },
  datePreviewTitle: { fontSize: 12, fontWeight: '700', color: palette.ink, marginBottom: 4 },
  datePreviewRow: { fontSize: 12, color: palette.inkMuted },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  metricCell: {
    flexGrow: 1,
    minWidth: '45%',
    backgroundColor: palette.canvas,
    padding: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: palette.border,
  },
  metricLabel: { fontSize: 11, fontWeight: '600', color: palette.inkSubtle },
  metricVal: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.ink,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  linkRow: { marginTop: spacing.md, paddingTop: spacing.sm },
  linkText: { fontSize: 13, fontWeight: '600', color: palette.accent },
  smallActionBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.sm,
    backgroundColor: palette.accentSoft,
  },
  smallActionText: { fontSize: 12, fontWeight: '700', color: palette.accent },
  emptyText: { fontSize: 13, color: palette.inkSubtle, marginTop: spacing.xs },
  catRow: {
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  catTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  catName: { fontSize: 14, fontWeight: '600', color: palette.ink },
  catRemaining: { fontSize: 14, fontWeight: '700', color: palette.ink, fontVariant: ['tabular-nums'] },
  progressTrack: {
    height: 6,
    backgroundColor: palette.surfaceMuted,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: { height: 6, borderRadius: 3 },
  catMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  catMetaText: { fontSize: 11, color: palette.inkSubtle, fontVariant: ['tabular-nums'] },
  catStatus: { fontSize: 11, fontWeight: '600' },
  todayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  todayTitle: { fontSize: 14, color: palette.ink },
  todayAmt: { fontSize: 14, fontWeight: '600', color: palette.ink, fontVariant: ['tabular-nums'] },
  cumulativeAmt: {
    fontSize: 24,
    fontWeight: '800',
    marginTop: spacing.xs,
    fontVariant: ['tabular-nums'],
  },
});
