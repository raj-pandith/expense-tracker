import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFinance } from '../../data/FinanceProvider';
import { YearMonth } from '../../domain/types';
import { exportMonthlyPdfReport } from '../../platform/pdf/reportService';
import { palette, radii, spacing } from '../../theme/tokens';
import { formatInr } from '../../utils/money';

export function TransactionsScreen({ initialMonth }: { initialMonth?: YearMonth }) {
  const { store, version, refresh } = useFinance();
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>(initialMonth ?? '');

  const entries = useMemo(() => {
    const all = store.listEntries(monthFilter ? { month: monthFilter } : undefined);
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (e) =>
        (e.title ?? '').toLowerCase().includes(q) ||
        (e.categoryName ?? '').toLowerCase().includes(q) ||
        (e.note ?? '').toLowerCase().includes(q) ||
        e.entryType.toLowerCase().includes(q),
    );
  }, [store, version, monthFilter, search]);

  const handleReverse = (id: string) => {
    store.reverseEntry(id, 'User requested reversal');
    refresh();
  };

  const handleExportPdf = async () => {
    const targetMonth = monthFilter || new Date().toISOString().slice(0, 7);
    await exportMonthlyPdfReport({
      month: targetMonth,
      summary: store.getMonthlySummary(targetMonth),
      categories: store.listCategoryBalances(),
      entries,
    });
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <View style={styles.filterBox}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search title, category, or note..."
          style={styles.input}
        />
        <TextInput
          value={monthFilter}
          onChangeText={setMonthFilter}
          placeholder="Filter month (YYYY-MM) or leave blank"
          style={styles.input}
        />
        <Pressable onPress={handleExportPdf} style={styles.exportBtn}>
          <Text style={styles.exportBtnText}>Export Monthly PDF Report</Text>
        </Pressable>
      </View>

      {entries.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No ledger entries match your filter.</Text>
        </View>
      ) : (
        entries.map((entry) => (
          <View
            key={entry.id}
            style={[styles.rowCard, entry.isReversed && styles.reversedCard]}
          >
            <View style={styles.rowTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>
                  {entry.title || entry.entryType}
                  {entry.isReversed ? ' (Reversed)' : ''}
                </Text>
                <Text style={styles.rowMeta}>
                  {entry.occurredAt.slice(0, 16).replace('T', ' ')}
                  {entry.categoryName ? ` · ${entry.categoryName}` : ''}
                </Text>
              </View>
              <Text style={styles.rowAmt}>{formatInr(entry.amountPaise)}</Text>
            </View>
            {entry.note ? <Text style={styles.rowNote}>{entry.note}</Text> : null}
            {!entry.isReversed && entry.entryType === 'EXPENSE' ? (
              <Pressable onPress={() => handleReverse(entry.id)} style={styles.reverseBtn}>
                <Text style={styles.reverseText}>Reverse Entry</Text>
              </Pressable>
            ) : null}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: palette.canvas },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 96 },
  filterBox: { gap: spacing.sm },
  input: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink,
  },
  emptyCard: {
    backgroundColor: palette.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: palette.border,
  },
  emptyText: { color: palette.inkSubtle, fontSize: 14 },
  rowCard: {
    backgroundColor: palette.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: palette.border,
  },
  reversedCard: { opacity: 0.55 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  rowTitle: { fontSize: 14, fontWeight: '700', color: palette.ink },
  rowMeta: { fontSize: 12, color: palette.inkSubtle, marginTop: 2 },
  rowAmt: { fontSize: 15, fontWeight: '700', color: palette.ink, fontVariant: ['tabular-nums'] },
  rowNote: { fontSize: 12, color: palette.inkMuted, marginTop: 6 },
  reverseBtn: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.sm,
    backgroundColor: palette.redSoft,
  },
  reverseText: { fontSize: 12, fontWeight: '600', color: palette.red },
  exportBtn: {
    backgroundColor: palette.accent,
    borderRadius: radii.sm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  exportBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});
