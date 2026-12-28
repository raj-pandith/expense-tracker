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
        <Text style={styles.title}>Lend to Friend (from Main Money)</Text>
        <View style={styles.stack}>
          <TextInput
            value={friendName}
            onChangeText={setFriendName}
            placeholder="Friend name"
            style={styles.input}
          />
          <TextInput
            value={loanReason}
            onChangeText={setLoanReason}
            placeholder="Reason (optional)"
            style={styles.input}
          />
          <View style={styles.inlineRow}>
            <TextInput
              value={loanAmount}
              onChangeText={setLoanAmount}
              keyboardType="decimal-pad"
              placeholder="Amount lent (₹)"
              style={[styles.input, { flex: 1 }]}
            />
            <Pressable onPress={handleAddFriendAndLend} style={styles.btn}>
              <Text style={styles.btnText}>Lend</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Loans & Repayments</Text>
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
                      placeholder="Repay ₹"
                      style={[styles.input, { flex: 1 }]}
                    />
                    <Pressable onPress={() => handleRepay(loan.id)} style={styles.btn}>
                      <Text style={styles.btnText}>Save</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable onPress={() => setRepayLoanId(loan.id)} style={styles.repayLink}>
                    <Text style={styles.repayText}>Record Repayment</Text>
                  </Pressable>
                )
              ) : (
                (() => {
                  const oneWeekMs = 7 * 24 * 60 * 60 * 1000;
                  const canDelete =
                    loan.lastRepaidAt !== null &&
                    Date.now() - new Date(loan.lastRepaidAt).getTime() >= oneWeekMs;
                  return (
                    <View style={styles.deleteRow}>
                      <Pressable
                        onPress={() => handleDeleteRepaidLoan(loan.id)}
                        disabled={!canDelete}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !canDelete }}
                        accessibilityLabel={`Delete repaid loan for ${loan.friendName}`}
                        style={[styles.deleteBtn, !canDelete && styles.deleteBtnDisabled]}
                      >
                        <Text
                          style={[
                            styles.deleteBtnText,
                            !canDelete && styles.deleteBtnTextDisabled,
                          ]}
                        >
                          Delete
                        </Text>
                      </Pressable>
                      {!canDelete ? (
                        <Text style={styles.deleteHint}>
                          Available 1 week after repayment
                        </Text>
                      ) : null}
                    </View>
                  );
                })()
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
  repayLink: { marginTop: 6 },
  repayText: { fontSize: 13, fontWeight: '600', color: palette.accent },
  deleteRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  deleteBtn: {
    alignSelf: 'flex-start',
    backgroundColor: palette.redSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  deleteBtnDisabled: {
    backgroundColor: palette.surfaceMuted,
  },
  deleteBtnText: { fontSize: 12, fontWeight: '700', color: palette.red },
  deleteBtnTextDisabled: { color: palette.inkSubtle },
  deleteHint: { fontSize: 11, color: palette.inkSubtle },
  errorText: { color: palette.red, fontSize: 13, fontWeight: '600' },
});
