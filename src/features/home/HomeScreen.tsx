import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MonthCalendar } from '../../components/MonthCalendar';
import { useFinance } from '../../data/FinanceProvider';
import {
  computeBalancesFromLedger,
  computeCategoryBalance,
  computeMonthCumulativeSavedPaise,
} from '../../domain/calculations/balances';
import { YearMonth } from '../../domain/types';
import { elevation, palette, radii, spacing } from '../../theme/tokens';
import { formatShortDate, formatYearMonth, getMonthBounds } from '../../utils/date';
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
  const { store, version, refresh } = useFinance();
  const todayIso = new Date().toISOString().slice(0, 10);
  const currentMonth = todayIso.slice(0, 7);

  const [selectedMonth, setSelectedMonth] = useState<YearMonth>(currentMonth);
  const [selectedDate, setSelectedDate] = useState<string | null>(todayIso);
  const [showMainMoneyInfo, setShowMainMoneyInfo] = useState(false);

  const summary = useMemo(() => store.getMonthlySummary(selectedMonth), [store, selectedMonth, version]);
  const allEntries = useMemo(() => store.listEntries(), [store, version]);
  const allCategories = useMemo(() => store.listCategoryBalances(true), [store, version]);
  const loans = useMemo(() => store.listLoans(), [store, version]);
  const monthEntries = useMemo(
    () => store.listEntries({ month: selectedMonth }),
    [store, selectedMonth, version],
  );

  const monthEndExclusive = useMemo(
    () => getMonthBounds(selectedMonth).endExclusive,
    [selectedMonth],
  );

  const entriesUpToSelectedMonth = useMemo(
    () => allEntries.filter((e) => e.occurredAt < monthEndExclusive),
    [allEntries, monthEndExclusive],
  );

  const currentBalances = useMemo(() => store.getBalances(), [store, version]);

  const balances = useMemo(() => {
    if (selectedMonth === currentMonth) {
      return currentBalances;
    }
    const base = computeBalancesFromLedger(
      entriesUpToSelectedMonth,
      [],
      [],
      0,
      selectedMonth,
    );
    return {
      ...base,
      outstandingReceivablesPaise: currentBalances.outstandingReceivablesPaise,
      totalNetPositionPaise: (base.totalAvailableCashPaise +
        currentBalances.outstandingReceivablesPaise) as typeof base.totalNetPositionPaise,
    };
  }, [currentBalances, currentMonth, entriesUpToSelectedMonth, selectedMonth]);

  const categories = useMemo(() => {
    const mapped = allCategories.map((c) => ({
      ...c,
      ...computeCategoryBalance(c.categoryId, allEntries, selectedMonth),
    }));
    if (selectedMonth === currentMonth) {
      return mapped.filter((c) => !c.isArchived);
    }
    return mapped.filter(
      (c) => c.allocatedPaise > 0 || c.spentPaise > 0 || c.returnedPaise > 0,
    );
  }, [allCategories, allEntries, currentMonth, selectedMonth]);

  const activeLoansCount = useMemo(
    () => loans.filter((l) => l.outstandingPaise > 0).length,
    [loans],
  );

  const monthlySavingsHistory = useMemo(() => {
    const months = new Set<YearMonth>();
    for (const e of allEntries) {
      if (!e.isReversed) {
        const m = e.occurredAt.slice(0, 7);
        if (m < selectedMonth) {
          months.add(m);
        }
      }
    }
    return [...months]
      .sort((a, b) => b.localeCompare(a))
      .map((month) => ({
        month,
        savedPaise: computeMonthCumulativeSavedPaise(month, allEntries),
        isCarried: allEntries.some(
          (e) => !e.isReversed && e.relatedEntryId === `CARRY_SAVED:${month}`,
        ),
      }));
  }, [allEntries, selectedMonth]);
  const cumulativeSaved = useMemo(
    () => monthlySavingsHistory.reduce((sum, item) => sum + item.savedPaise, 0),
    [monthlySavingsHistory],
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

  const selectedDateTotalPaise = useMemo(
    () => selectedDateExpenses.reduce((sum, e) => sum + e.amountPaise, 0),
    [selectedDateExpenses],
  );

  const mainMoneyBreakdown = useMemo(() => {
    let priorSavedPaise = 0;
    let monthlyAddedPaise = 0;
    let friendRepaidPaise = 0;
    let returnedFromCategoriesPaise = 0;
    let allocatedToCategoriesPaise = 0;
    let friendLentPaise = 0;
    let removedOrDirectPaise = 0;

    for (const e of monthEntries) {
      if (e.isReversed) continue;
      if (e.entryType === 'MONEY_ADDED') {
        if (e.relatedEntryId?.startsWith('CARRY_SAVED:')) {
          priorSavedPaise += e.amountPaise;
        } else {
          monthlyAddedPaise += e.amountPaise;
        }
      } else if (e.entryType === 'FRIEND_REPAYMENT') {
        friendRepaidPaise += e.amountPaise;
      } else if (e.entryType === 'CATEGORY_RETURNED') {
        returnedFromCategoriesPaise += e.amountPaise;
      } else if (e.entryType === 'CATEGORY_ALLOCATED' || e.entryType === 'CATEGORY_TOP_UP') {
        allocatedToCategoriesPaise += e.amountPaise;
      } else if (e.entryType === 'FRIEND_LOAN') {
        friendLentPaise += e.amountPaise;
      } else if (
        e.entryType === 'MONEY_REMOVED' ||
        (e.entryType === 'EXPENSE' && e.categoryId === null)
      ) {
        removedOrDirectPaise += e.amountPaise;
      }
    }

    return {
      priorSavedPaise,
      monthlyAddedPaise,
      friendRepaidPaise,
      returnedFromCategoriesPaise,
      allocatedToCategoriesPaise,
      friendLentPaise,
      removedOrDirectPaise,
    };
  }, [monthEntries]);

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {/* Top Position Banner */}
      <View style={styles.heroCard}>
        <View style={styles.heroRow}>
          <View>
            <Text style={styles.heroLabel}>
              {selectedMonth === currentMonth
                ? 'Spent this month'
                : `Spent in ${formatYearMonth(selectedMonth)}`}
            </Text>
            <Text style={styles.heroAmount}>{formatInr(summary.spentPaise)}</Text>
          </View>
          <View style={styles.heroRight}>
            <View style={styles.mainMoneyHeader}>
              <Text style={styles.heroLabel}>Main Money</Text>
              <Pressable
                onPress={() => setShowMainMoneyInfo((prev) => !prev)}
                accessibilityRole="button"
                accessibilityLabel="Main Money breakdown"
                hitSlop={6}
              >
                <Ionicons
                  name={showMainMoneyInfo ? 'information-circle' : 'information-circle-outline'}
                  size={18}
                  color={showMainMoneyInfo ? palette.accent : palette.inkMuted}
                />
              </Pressable>
            </View>
            <Text style={styles.heroMain}>{formatInr(balances.mainMoneyPaise)}</Text>
          </View>
        </View>

        {showMainMoneyInfo ? (
          <View style={styles.infoBox}>
            <View style={styles.infoBoxHeader}>
              <Text style={styles.infoBoxTitle}>How Main Money is calculated</Text>
              <Pressable onPress={() => setShowMainMoneyInfo(false)} hitSlop={8}>
                <Text style={styles.infoBoxClose}>Close</Text>
              </Pressable>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>+ Saved money (prior months)</Text>
              <Text style={styles.infoVal}>
                {formatInr(mainMoneyBreakdown.priorSavedPaise as never)}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>+ Monthly added money</Text>
              <Text style={styles.infoVal}>
                {formatInr(mainMoneyBreakdown.monthlyAddedPaise as never)}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>+ Received money from friend</Text>
              <Text style={styles.infoVal}>
                {formatInr(mainMoneyBreakdown.friendRepaidPaise as never)}
              </Text>
            </View>
            {mainMoneyBreakdown.returnedFromCategoriesPaise > 0 ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>+ Returned from categories</Text>
                <Text style={styles.infoVal}>
                  {formatInr(mainMoneyBreakdown.returnedFromCategoriesPaise as never)}
                </Text>
              </View>
            ) : null}
            {mainMoneyBreakdown.allocatedToCategoriesPaise > 0 ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>- Allocated to categories</Text>
                <Text style={styles.infoValMuted}>
                  {formatInr(mainMoneyBreakdown.allocatedToCategoriesPaise as never)}
                </Text>
              </View>
            ) : null}
            {mainMoneyBreakdown.friendLentPaise > 0 ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>- Lent to friends</Text>
                <Text style={styles.infoValMuted}>
                  {formatInr(mainMoneyBreakdown.friendLentPaise as never)}
                </Text>
              </View>
            ) : null}
            {mainMoneyBreakdown.removedOrDirectPaise > 0 ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>- Removed money</Text>
                <Text style={styles.infoValMuted}>
                  {formatInr(mainMoneyBreakdown.removedOrDirectPaise as never)}
                </Text>
              </View>
            ) : null}
            <View style={styles.infoDivider} />
            <View style={styles.infoRow}>
              <Text style={styles.infoTotalLabel}>Main Money</Text>
              <Text style={styles.infoTotalVal}>{formatInr(balances.mainMoneyPaise)}</Text>
            </View>
          </View>
        ) : null}
        <View style={styles.heroDivider} />
        <View style={styles.heroSubRow}>
          <Text style={styles.subStat}>
            Receivables: <Text style={styles.subStatStrong}>{formatInr(balances.outstandingReceivablesPaise)}</Text>
          </Text>
        </View>
      </View>

      {/* Section 1: Calendar & Monthly Summary */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="calendar-outline" size={17} color={palette.accent} />
            <Text style={styles.sectionTitle}>{formatYearMonth(selectedMonth)}</Text>
          </View>
          <View style={styles.monthNav}>
            <Pressable
              onPress={() => {
                setSelectedMonth((m) => shiftMonth(m, -1));
                setSelectedDate(null);
              }}
              style={[
                styles.navBtn,
                styles.navBtnRow,
                selectedMonth < currentMonth && styles.navBtnRedOutline,
              ]}
            >
              <Ionicons
                name="chevron-back"
                size={13}
                color={selectedMonth < currentMonth ? palette.red : palette.ink}
              />
              <Text
                style={[
                  styles.navBtnText,
                  selectedMonth < currentMonth && styles.navBtnTextRed,
                ]}
              >
                Prev
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setSelectedMonth(currentMonth);
                setSelectedDate(todayIso);
              }}
              style={[styles.navBtn, selectedMonth === currentMonth && styles.navBtnRedOutline]}
            >
              <Text
                style={[
                  styles.navBtnText,
                  selectedMonth === currentMonth && styles.navBtnTextRed,
                ]}
              >
                Today
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setSelectedMonth((m) => shiftMonth(m, 1));
                setSelectedDate(null);
              }}
              style={[
                styles.navBtn,
                styles.navBtnRow,
                selectedMonth > currentMonth && styles.navBtnRedOutline,
              ]}
            >
              <Text
                style={[
                  styles.navBtnText,
                  selectedMonth > currentMonth && styles.navBtnTextRed,
                ]}
              >
                Next
              </Text>
              <Ionicons
                name="chevron-forward"
                size={13}
                color={selectedMonth > currentMonth ? palette.red : palette.ink}
              />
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
              {formatShortDate(selectedDate)} · {selectedDateExpenses.length} expense(s)
            </Text>
            {selectedDateExpenses.length === 0 ? (
              <Text style={styles.datePreviewRow}>No expenses on this date.</Text>
            ) : (
              <>
                {selectedDateExpenses.map((e) => (
                  <View key={e.id} style={styles.datePreviewItemRow}>
                    <Text style={styles.datePreviewRow}>
                      {e.title || e.categoryName || 'Direct Main Expense'}
                    </Text>
                    <Text style={styles.datePreviewAmt}>{formatInr(e.amountPaise)}</Text>
                  </View>
                ))}
                <View style={styles.datePreviewDivider} />
                <View style={styles.datePreviewItemRow}>
                  <Text style={styles.datePreviewTotalLabel}>Total</Text>
                  <Text style={styles.datePreviewTotalVal}>
                    {formatInr(selectedDateTotalPaise as never)}
                  </Text>
                </View>
              </>
            )}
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
          <View style={styles.sectionTitleRow}>
            <Ionicons name="pie-chart-outline" size={17} color={palette.accent} />
            <Text style={styles.sectionTitle}>Category Budgets</Text>
          </View>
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
      <View style={[styles.section, styles.sectionRelative]}>
        {balances.outstandingReceivablesPaise > 0 ? <View style={styles.receivableDot} /> : null}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="people-outline" size={17} color={palette.accent} />
            <Text style={styles.sectionTitle}>Friends & Lending</Text>
          </View>
          <Pressable onPress={onOpenFriends} style={styles.smallActionBtn}>
            <Text style={styles.smallActionText}>Manage</Text>
          </Pressable>
        </View>
        <Text style={styles.subStat}>
          Outstanding receivable:{' '}
          <Text style={styles.subStatStrong}>{formatInr(balances.outstandingReceivablesPaise)}</Text>{' '}
          ({activeLoansCount} active)
        </Text>
      </View>

      {/* Section 5: Cumulative Savings */}
      <View style={[styles.section, { marginBottom: 96 }]}>
        <View style={styles.sectionTitleRow}>
          <Ionicons name="trending-up-outline" size={17} color={palette.accent} />
          <Text style={styles.sectionTitle}>Total Cumulative Savings</Text>
        </View>
        <Text
          style={[
            styles.cumulativeAmt,
            { color: cumulativeSaved < 0 ? palette.red : palette.accent },
          ]}
        >
          {formatInr(cumulativeSaved as never)}
        </Text>
        <Text style={styles.emptyText}>
          remaining main money + unused category money (up to last month).
        </Text>
        {monthlySavingsHistory.length > 0 ? (
          <View style={styles.savingsBreakdown}>
            {monthlySavingsHistory.map((item) => (
              <View key={item.month} style={styles.savingsRow}>
                <Text style={styles.savingsMonth}>{formatYearMonth(item.month)}</Text>
                <View style={styles.savingsRight}>
                  <Text
                    style={[
                      styles.savingsAmt,
                      { color: item.savedPaise < 0 ? palette.red : palette.green },
                    ]}
                  >
                    {formatInr(item.savedPaise)}
                  </Text>
                  {item.savedPaise > 0 ? (
                    item.isCarried ? (
                      <Text style={styles.carriedBadge}>Added ✓</Text>
                    ) : (
                      <Pressable
                        onPress={() => {
                          store.carrySavedMonthToMain(item.month);
                          refresh();
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Add ${formatYearMonth(item.month)} savings to Main Money`}
                        style={styles.carryBtn}
                      >
                        <Text style={styles.carryBtnText}>Add to Main</Text>
                      </Pressable>
                    )
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : null}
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
  mainMoneyHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoIconBtn: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoIconBtnActive: {
    backgroundColor: palette.accent,
    borderColor: palette.accent,
  },
  infoIconText: {
    fontSize: 11,
    fontWeight: '700',
    color: palette.inkMuted,
    lineHeight: 13,
  },
  infoIconTextActive: { color: '#FFFFFF' },
  infoBox: {
    marginTop: spacing.md,
    backgroundColor: palette.surfaceMuted,
    borderRadius: radii.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: palette.border,
    gap: 6,
  },
  infoBoxHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  infoBoxTitle: { fontSize: 12, fontWeight: '700', color: palette.ink },
  infoBoxClose: { fontSize: 12, fontWeight: '600', color: palette.accent },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  infoLabel: { fontSize: 12, color: palette.inkMuted },
  infoVal: { fontSize: 12, fontWeight: '700', color: palette.green, fontVariant: ['tabular-nums'] },
  infoValMuted: { fontSize: 12, fontWeight: '600', color: palette.inkMuted, fontVariant: ['tabular-nums'] },
  infoDivider: { height: 1, backgroundColor: palette.border, marginVertical: 2 },
  infoTotalLabel: { fontSize: 12, fontWeight: '700', color: palette.ink },
  infoTotalVal: { fontSize: 13, fontWeight: '800', color: palette.ink, fontVariant: ['tabular-nums'] },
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
  sectionRelative: { position: 'relative' },
  receivableDot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.red,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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
  navBtnRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  navBtnRedOutline: {
    borderColor: palette.red,
    borderWidth: 1.5,
  },
  navBtnText: { fontSize: 12, fontWeight: '600', color: palette.ink },
  navBtnTextRed: { color: palette.red },
  datePreview: {
    backgroundColor: palette.surfaceMuted,
    padding: spacing.sm,
    borderRadius: radii.sm,
    marginTop: spacing.sm,
  },
  datePreviewTitle: { fontSize: 12, fontWeight: '700', color: palette.ink, marginBottom: 4 },
  datePreviewItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  datePreviewRow: { fontSize: 12, color: palette.inkMuted },
  datePreviewAmt: { fontSize: 12, fontWeight: '600', color: palette.ink, fontVariant: ['tabular-nums'] },
  datePreviewDivider: { height: 1, backgroundColor: palette.border, marginVertical: 4 },
  datePreviewTotalLabel: { fontSize: 12, fontWeight: '700', color: palette.ink },
  datePreviewTotalVal: { fontSize: 13, fontWeight: '800', color: palette.ink, fontVariant: ['tabular-nums'] },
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
  savingsBreakdown: {
    marginTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    paddingTop: spacing.sm,
    gap: 6,
  },
  savingsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  savingsMonth: { fontSize: 13, fontWeight: '600', color: palette.inkMuted },
  savingsRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  savingsAmt: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  carryBtn: {
    backgroundColor: palette.accentSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.sm,
  },
  carryBtnText: { fontSize: 11, fontWeight: '700', color: palette.accent },
  carriedBadge: { fontSize: 11, fontWeight: '700', color: palette.green },
});
