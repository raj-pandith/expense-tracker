import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFinance } from '../../data/FinanceProvider';
import { DomainError } from '../../domain/types';
import { palette, radii, spacing } from '../../theme/tokens';
import { formatInr, inrToPaise } from '../../utils/money';

export function FriendsScreen() {
  const { store, version, refresh } = useFinance();
  const [friendName, setFriendName] = useState('');
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [loanAmount, setLoanAmount] = useState('');
  const [repayLoanId, setRepayLoanId] = useState<string | null>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  const friends = useMemo(() => store.listFriends(), [store, version]);
  const loans = useMemo(() => store.listLoans(), [store, version]);

  const handleAddFriend = () => {
    try {
      setError(null);
      const id = store.addFriend({ displayName: friendName });
      setFriendName('');
      setSelectedFriendId(id);
      refresh();
    } catch (e) {
      setError(e instanceof DomainError ? e.message : 'Unable to add friend.');
    }
  };

  const handleCreateLoan = () => {
    try {
      setError(null);
      if (!selectedFriendId) throw new DomainError('FRIEND_NOT_FOUND', 'Select a friend first.');
      store.createLoan({
        friendId: selectedFriendId,
        principalPaise: inrToPaise(loanAmount),
      });
      setLoanAmount('');
      refresh();
    } catch (e) {
      setError(e instanceof DomainError ? e.message : 'Unable to create loan.');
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

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <View style={styles.card}>
        <Text style={styles.title}>Add Friend</Text>
        <View style={styles.inlineRow}>
          <TextInput
            value={friendName}
            onChangeText={setFriendName}
            placeholder="Friend name"
            style={[styles.input, { flex: 1 }]}
          />
          <Pressable onPress={handleAddFriend} style={styles.btn}>
            <Text style={styles.btnText}>Add</Text>
          </Pressable>
        </View>
      </View>

      {friends.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.title}>Lend Money (from Main Money)</Text>
          <View style={styles.chipWrap}>
            {friends.map((f) => (
              <Pressable
                key={f.id}
                onPress={() => setSelectedFriendId(f.id)}
                style={[styles.chip, selectedFriendId === f.id && styles.chipActive]}
              >
                <Text style={[styles.chipText, selectedFriendId === f.id && styles.chipTextActive]}>
                  {f.displayName}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.inlineRow}>
            <TextInput
              value={loanAmount}
              onChangeText={setLoanAmount}
              keyboardType="decimal-pad"
              placeholder="Amount (₹)"
              style={[styles.input, { flex: 1 }]}
            />
            <Pressable onPress={handleCreateLoan} style={styles.btn}>
              <Text style={styles.btnText}>Lend</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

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
              ) : null}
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
  errorText: { color: palette.red, fontSize: 13, fontWeight: '600' },
});
