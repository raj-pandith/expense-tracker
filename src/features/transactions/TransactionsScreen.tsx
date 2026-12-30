import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFinance } from '../../data/FinanceProvider';
import { YearMonth } from '../../domain/types';
import { palette, radii, spacing } from '../../theme/tokens';
import { formatShortDate } from '../../utils/date';
import { formatInr } from '../../utils/money';

const MONTH_OPTIONS = [
  { value: '', label: 'All Months' },
  { value: '01', label: 'Jan' },
  { value: '02', label: 'Feb' },
  { value: '03', label: 'Mar' },
  { value: '04', label: 'Apr' },
  { value: '05', label: 'May' },
  { value: '06', label: 'Jun' },
  { value: '07', label: 'Jul' },
  { value: '08', label: 'Aug' },
  { value: '09', label: 'Sep' },
  { value: '10', label: 'Oct' },
  { value: '11', label: 'Nov' },
  { value: '12', label: 'Dec' },
] as const;

export function TransactionsScreen({ initialMonth }: { initialMonth?: YearMonth }) {
  const { store, version, refresh } = useFinance();
  const [search, setSearch] = useState('');
  const [selectedYear, setSelectedYear] = useState<string>(
    initialMonth ? initialMonth.slice(0, 4) : '',
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(
    initialMonth ? initialMonth.slice(5, 7) : '',
  );
  const [openPicker, setOpenPicker] = useState<'year' | 'month' | null>(null);
  const [pendingReverseId, setPendingReverseId] = useState<string | null>(null);

  const allEntries = useMemo(() => store.listEntries(), [store, version]);

  const yearOptions = useMemo(() => {
    const years = new Set<string>([String(new Date().getFullYear())]);
    if (initialMonth) years.add(initialMonth.slice(0, 4));
    for (const e of allEntries) {
      const y = e.occurredAt.slice(0, 4);
      if (/^\d{4}$/.test(y)) years.add(y);
    }
    return [
      { value: '', label: 'All Years' },
      ...[...years].sort((a, b) => b.localeCompare(a)).map((y) => ({ value: y, label: y })),
    ];
  }, [allEntries, initialMonth]);

  const entries = useMemo(() => {
    const filteredByDate = allEntries.filter((e) => {
      if (selectedYear && !e.occurredAt.startsWith(`${selectedYear}-`)) return false;
      if (selectedMonth && e.occurredAt.slice(5, 7) !== selectedMonth) return false;
      return true;
    });
    const q = search.trim().toLowerCase();
    if (!q) return filteredByDate;
    return filteredByDate.filter(
      (e) =>
        (e.title ?? '').toLowerCase().includes(q) ||
        (e.categoryName ?? '').toLowerCase().includes(q) ||
        (e.note ?? '').toLowerCase().includes(q) ||
        e.entryType.toLowerCase().includes(q),
    );
  }, [allEntries, selectedYear, selectedMonth, search]);

  const handleReverse = (id: string) => {
    store.reverseEntry(id, 'User requested reversal');
    setPendingReverseId(null);
    refresh();
  };

  const selectedMonthLabel =
    MONTH_OPTIONS.find((m) => m.value === selectedMonth)?.label ?? 'All Months';

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <View style={styles.filterBox}>
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={16} color={palette.inkSubtle} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search title, category, or note..."
            placeholderTextColor={palette.inkSubtle}
            style={styles.searchInput}
          />
        </View>
        <View style={styles.selectRow}>
          <Pressable
            onPress={() => setOpenPicker('year')}
            accessibilityRole="button"
            accessibilityLabel="Select year"
            style={styles.selectBtn}
          >
            <Text style={styles.selectText}>{selectedYear || 'All Years'}</Text>
            <Ionicons name="chevron-down" size={15} color={palette.inkMuted} />
          </Pressable>
          <Pressable
            onPress={() => setOpenPicker('month')}
            accessibilityRole="button"
            accessibilityLabel="Select month"
            style={styles.selectBtn}
          >
            <Text style={styles.selectText}>{selectedMonthLabel}</Text>
            <Ionicons name="chevron-down" size={15} color={palette.inkMuted} />
          </Pressable>
        </View>
      </View>

      <Modal
        visible={openPicker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setOpenPicker(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setOpenPicker(null)}>
          <View style={styles.modalCard} onStartShouldSetResponder={() => true}>
            <Text style={styles.modalTitle}>
              {openPicker === 'year' ? 'Select Year' : 'Select Month'}
            </Text>
            <ScrollView style={styles.modalList}>
              {(openPicker === 'year' ? yearOptions : MONTH_OPTIONS).map((opt) => {
                const active =
                  openPicker === 'year'
                    ? selectedYear === opt.value
                    : selectedMonth === opt.value;
                return (
                  <Pressable
                    key={opt.value || 'all'}
                    onPress={() => {
                      if (openPicker === 'year') {
                        setSelectedYear(opt.value);
                      } else {
                        setSelectedMonth(opt.value);
                      }
                      setOpenPicker(null);
                    }}
                    style={[styles.modalOption, active && styles.modalOptionActive]}
                  >
                    <Text
                      style={[
                        styles.modalOptionText,
                        active && styles.modalOptionTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>

      {entries.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No ledger entries match your filter.</Text>
        </View>
      ) : (
        <View style={styles.entriesList}>
          {entries.map((entry, idx) => {
            const occurredMs = new Date(entry.occurredAt).getTime();
            const canReverse =
              !entry.isReversed &&
              entry.entryType === 'EXPENSE' &&
              !Number.isNaN(occurredMs) &&
              Date.now() - occurredMs <= 12 * 60 * 60 * 1000;
            return (
              <View
                key={entry.id}
                style={[
                  styles.rowCard,
                  idx > 0 && styles.rowDivider,
                  entry.isReversed && styles.reversedCard,
                ]}
              >
                <View style={styles.rowTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>
                      {entry.title || entry.entryType}
                      {entry.isReversed ? ' (Reversed)' : ''}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {formatShortDate(entry.occurredAt)}
                      {entry.categoryName ? ` · ${entry.categoryName}` : ''}
                    </Text>
                  </View>
                  <Text style={styles.rowAmt}>{formatInr(entry.amountPaise)}</Text>
                </View>
                {entry.note ? <Text style={styles.rowNote}>{entry.note}</Text> : null}
                {canReverse ? (
                  pendingReverseId === entry.id ? (
                    <View style={styles.reverseConfirmRow}>
                      <Text style={styles.reverseConfirmLabel}>Reverse this entry?</Text>
                      <Pressable
                        onPress={() => handleReverse(entry.id)}
                        style={styles.reverseConfirmBtn}
                      >
                        <Text style={styles.reverseConfirmText}>Confirm</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setPendingReverseId(null)}
                        style={styles.reverseCancelBtn}
                      >
                        <Text style={styles.reverseCancelText}>Cancel</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => setPendingReverseId(entry.id)}
                      style={styles.reverseBtn}
                    >
                      <Ionicons name="arrow-undo-outline" size={13} color={palette.red} />
                      <Text style={styles.reverseText}>Reverse Entry</Text>
                    </Pressable>
                  )
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: palette.canvas },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 96 },
  filterBox: { gap: spacing.sm },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    color: palette.ink,
  },
  selectRow: { flexDirection: 'row', gap: spacing.sm },
  selectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  selectText: { fontSize: 14, color: palette.ink, fontWeight: '600' },
  selectChevron: { fontSize: 12, color: palette.inkMuted },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 20, 19, 0.45)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: palette.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    maxHeight: 360,
    borderWidth: 1,
    borderColor: palette.border,
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.ink,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  modalList: { maxHeight: 280 },
  modalOption: {
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
  },
  modalOptionActive: { backgroundColor: palette.accentSoft },
  modalOptionText: { fontSize: 14, color: palette.ink },
  modalOptionTextActive: { color: palette.accent, fontWeight: '700' },
  emptyCard: {
    backgroundColor: palette.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: palette.border,
  },
  emptyText: { color: palette.inkSubtle, fontSize: 14 },
  entriesList: {
    backgroundColor: palette.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: spacing.md,
    overflow: 'hidden',
  },
  rowCard: {
    margin: 0,
    paddingHorizontal: 0,
    paddingVertical: 8,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  reversedCard: { opacity: 0.55 },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowTitle: { fontSize: 14, fontWeight: '600', color: palette.ink },
  rowMeta: { fontSize: 12, color: palette.inkSubtle, marginTop: 1 },
  rowAmt: { fontSize: 14, fontWeight: '700', color: palette.ink, fontVariant: ['tabular-nums'] },
  rowNote: { fontSize: 12, color: palette.inkMuted, marginTop: 3 },
  reverseBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
    backgroundColor: palette.redSoft,
  },
  reverseText: { fontSize: 12, fontWeight: '600', color: palette.red },
  reverseConfirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: 6,
  },
  reverseConfirmLabel: { fontSize: 12, fontWeight: '600', color: palette.inkMuted },
  reverseConfirmBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
    backgroundColor: palette.red,
  },
  reverseConfirmText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  reverseCancelBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surfaceMuted,
  },
  reverseCancelText: { fontSize: 12, fontWeight: '600', color: palette.ink },
});
