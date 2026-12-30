import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFinance } from '../../data/FinanceProvider';
import { DomainError } from '../../domain/types';
import { palette, radii, spacing } from '../../theme/tokens';
import { formatShortDate } from '../../utils/date';
import { formatInr, inrToPaise } from '../../utils/money';

export function FriendsScreen() {
  const { store, version, refresh } = useFinance();
  const [friendName, setFriendName] = useState('');
  const [loanAmount, setLoanAmount] = useState('');
  const [loanReason, setLoanReason] = useState('');
  const [repayLoanId, setRepayLoanId] = useState<string | null>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  const friends = useMemo(() => store.listFriends(), [store, version]);
  const loans = useMemo(() => store.listLoans(), [store, version]);
  const mainMoneyPaise = useMemo(() => store.getBalances().mainMoneyPaise, [store, version]);

  const handleAddFriendAndLend = () => {
    try {
      setError(null);
      const trimmedName = friendName.trim();
      if (!trimmedName) {
        throw new DomainError('VALIDATION_ERROR', 'Friend name is required.');
      }
      const principalPaise = inrToPaise(loanAmount);
      if (principalPaise > mainMoneyPaise) {
        throw new DomainError('INSUFFICIENT_MAIN_BALANCE', 'Insufficient Main Money balance.');
      }

      const existing = friends.find(
        (f) => f.displayName.trim().toLowerCase() === trimmedName.toLowerCase(),
      );
      const friendId = existing ? existing.id : store.addFriend({ displayName: trimmedName });
      store.createLoan({
        friendId,
        principalPaise,
        note: loanReason.trim() || undefined,
      });

      setFriendName('');
      setLoanAmount('');
      setLoanReason('');
      refresh();
    } catch (e) {
      setError(e instanceof DomainError ? e.message : 'Unable to lend money.');
    }
  };

  const handleRepay = (loanId: string) => {
    try {
      setError(null);
      store.recordRepayment({ loanId, amountPaise: inrToPaise(repayAmount) });
      setRepayAmount('');
      setRepayLoanId(null);
      refresh();
    } catch (e) {
      setError(e instanceof DomainError ? e.message : 'Unable to record repayment.');
    }
  };

  const handleDeleteRepaidLoan = (loanId: string) => {
    try {
      setError(null);
      store.deleteRepaidLoan(loanId);
      refresh();
    } catch (e) {
      setError(e instanceof DomainError ? e.message : 'Unable to delete loan.');
    }
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="person-add-outline" size={17} color={palette.accent} />
          <Text style={[styles.title, { marginBottom: 0 }]}>Lend to Friend (from Main Money)</Text>
        </View>
        <View style={styles.stack}>
          <TextInput
            value={friendName}
            onChangeText={setFriendName}
            placeholder="Enter friend name (e.g. Aarav)"
            placeholderTextColor={palette.inkSubtle}
            style={styles.input}
          />
          <TextInput
            value={loanReason}
            onChangeText={setLoanReason}
            placeholder="Reason for lending (optional)"
            placeholderTextColor={palette.inkSubtle}
            style={styles.input}
          />
          <View style={styles.inlineRow}>
            <TextInput
              value={loanAmount}
              onChangeText={setLoanAmount}
              keyboardType="decimal-pad"
              placeholder="Enter amount lent in ₹ (e.g. 500)"
              placeholderTextColor={palette.inkSubtle}
              style={[styles.input, { flex: 1 }]}
            />
            <Pressable onPress={handleAddFriendAndLend} style={styles.btn}>
              <Text style={styles.btnText}>Lend</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="receipt-outline" size={17} color={palette.accent} />
          <Text style={[styles.title, { marginBottom: 0 }]}>Loans & Repayments</Text>
        </View>
        {loans.length === 0 ? (
          <Text style={styles.emptyText}>No loans recorded.</Text>
        ) : (
          loans.map((loan) => (
            <View key={loan.id} style={styles.loanRow}>
              <View style={styles.loanTop}>
                <Text style={styles.loanName}>{loan.friendName}</Text>
                <Text style={styles.loanStatus}>{loan.status}</Text>
              </View>
              <Text style={styles.loanMeta}>
                Outstanding: {formatInr(loan.outstandingPaise)} of {formatInr(loan.principalPaise)}
              </Text>
              <Text style={styles.loanMeta}>
                Date: {formatShortDate(loan.lentAt)}
                {loan.note ? ` · Reason: ${loan.note}` : ''}
              </Text>
              {loan.outstandingPaise > 0 ? (
                repayLoanId === loan.id ? (
                  <View style={[styles.inlineRow, { marginTop: spacing.sm }]}>
                    <TextInput
                      value={repayAmount}
                      onChangeText={setRepayAmount}
                      keyboardType="decimal-pad"
                      placeholder="Enter repaid amount in ₹"
                      placeholderTextColor={palette.inkSubtle}
                      style={[styles.input, { flex: 1 }]}
                    />
                    <Pressable onPress={() => handleRepay(loan.id)} style={styles.btn}>
                      <Text style={styles.btnText}>Save</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable onPress={() => setRepayLoanId(loan.id)} style={styles.repayLink}>
                    <Ionicons name="cash-outline" size={14} color={palette.accent} />
                    <Text style={styles.repayText}>Record Repayment</Text>
                  </Pressable>
                )
              ) : (
                <Pressable
                  onPress={() => handleDeleteRepaidLoan(loan.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete repaid loan for ${loan.friendName}`}
                  style={styles.deleteBtn}
                >
                  <Ionicons name="trash-outline" size={13} color={palette.red} />
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </Pressable>
              )}
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: palette.canvas },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 96 },
  card: {
    backgroundColor: palette.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: palette.border,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.sm },
  title: { fontSize: 15, fontWeight: '700', color: palette.ink, marginBottom: spacing.sm },
  stack: { gap: spacing.sm },
  inlineRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: palette.canvas,
    color: palette.ink,
  },
  btn: {
    backgroundColor: palette.accent,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderRadius: radii.sm,
  },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm },
  chip: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: palette.canvas,
  },
  chipActive: { backgroundColor: palette.accent, borderColor: palette.accent },
  chipText: { fontSize: 13, color: palette.ink },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  emptyText: { fontSize: 13, color: palette.inkSubtle },
  loanRow: {
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  loanTop: { flexDirection: 'row', justifyContent: 'space-between' },
  loanName: { fontSize: 14, fontWeight: '700', color: palette.ink },
  loanStatus: { fontSize: 12, fontWeight: '700', color: palette.accent },
  loanMeta: { fontSize: 13, color: palette.inkMuted, marginTop: 2, fontVariant: ['tabular-nums'] },
  repayLink: { marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 5 },
  repayText: { fontSize: 13, fontWeight: '600', color: palette.accent },
  deleteBtn: {
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: palette.redSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  deleteBtnText: { fontSize: 12, fontWeight: '700', color: palette.red },
  errorText: { color: palette.red, fontSize: 13, fontWeight: '600' },
});
