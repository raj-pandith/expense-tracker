import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CategoryBalance, DomainError } from '../domain/types';
import { elevation, palette, radii, spacing } from '../theme/tokens';
import { formatInr, inrToPaise } from '../utils/money';

interface ModalBaseProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

function SheetModal({ visible, onClose, title, children }: ModalBaseProps) {
  const slideY = useRef(new Animated.Value(28)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      slideY.setValue(28);
      fade.setValue(0);
      Animated.parallel([
        Animated.timing(fade, {
          toValue: 1,
          duration: 200,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(slideY, {
          toValue: 0,
          useNativeDriver: true,
          damping: 22,
          stiffness: 240,
        }),
      ]).start();
    }
  }, [visible, slideY, fade]);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Animated.View
          style={[styles.sheet, { opacity: fade, transform: [{ translateY: slideY }] }]}
        >
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityRole="button">
              <Text style={styles.closeText}>Done</Text>
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function AddMoneyModal({
  visible,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (amountStr: string, note: string) => void;
}) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    try {
      setError(null);
      inrToPaise(amount);
      onSubmit(amount, note);
      setAmount('');
      setNote('');
      onClose();
    } catch (e) {
      setError(e instanceof DomainError ? e.message : 'Enter a valid amount in ₹.');
    }
  };

  return (
    <SheetModal visible={visible} onClose={onClose} title="Add Money to Main">
      <Text style={styles.label}>Amount (₹)</Text>
      <TextInput
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="e.g. 20000"
        style={styles.input}
      />
      <Text style={styles.label}>Source / Note (optional)</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder="e.g. Salary, Freelance"
        style={styles.input}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <Pressable onPress={handleSave} style={styles.primaryBtn}>
        <Text style={styles.primaryBtnText}>Add Money</Text>
      </Pressable>
    </SheetModal>
  );
}

export function AddExpenseModal({
  visible,
  onClose,
  categories,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  categories: CategoryBalance[];
  onSubmit: (input: {
    amountStr: string;
    categoryId: string;
    title: string;
    merchant: string;
    note: string;
  }) => void;
}) {
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(categories[0]?.categoryId ?? null);
  const [title, setTitle] = useState('');
  const [merchant, setMerchant] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible && (!categoryId || !categories.some((c) => c.categoryId === categoryId))) {
      setCategoryId(categories[0]?.categoryId ?? null);
    }
  }, [visible, categories, categoryId]);

  const handleSave = () => {
    try {
      setError(null);
      if (!categoryId) {
        setError('Please select a category.');
        return;
      }
      inrToPaise(amount);
      onSubmit({ amountStr: amount, categoryId, title, merchant, note });
      setAmount('');
      setTitle('');
      setMerchant('');
      setNote('');
      onClose();
    } catch (e) {
      setError(e instanceof DomainError ? e.message : 'Unable to save expense.');
    }
  };

  return (
    <SheetModal visible={visible} onClose={onClose} title="Record Expense">
      <Text style={styles.label}>Amount (₹)</Text>
      <TextInput
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="e.g. 250.50"
        style={styles.input}
      />

      <Text style={styles.label}>Category</Text>
      {categories.length === 0 ? (
        <Text style={styles.errorText}>Create an expense category first to record an expense.</Text>
      ) : (
        <View style={styles.chipWrap}>
          {categories.map((cat) => (
            <Pressable
              key={cat.categoryId}
              onPress={() => setCategoryId(cat.categoryId)}
              style={[styles.chip, categoryId === cat.categoryId && styles.chipActive]}
            >
              <Text style={[styles.chipText, categoryId === cat.categoryId && styles.chipTextActive]}>
                {cat.name} ({formatInr(cat.remainingPaise)})
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <Text style={styles.label}>Title (optional)</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Groceries"
        style={styles.input}
      />

      <Text style={styles.label}>Merchant / Place (optional)</Text>
      <TextInput
        value={merchant}
        onChangeText={setMerchant}
        placeholder="e.g. Local Mart"
        style={styles.input}
      />

      <Text style={styles.label}>Note (optional)</Text>
      <TextInput value={note} onChangeText={setNote} placeholder="Details" style={styles.input} />

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <Pressable onPress={handleSave} style={styles.primaryBtn}>
        <Text style={styles.primaryBtnText}>Save Expense</Text>
      </Pressable>
    </SheetModal>
  );
}

export function AddCategoryModal({
  visible,
  onClose,
  mainMoneyPaise,
  onSubmit,
}: {
  visible: boolean;
  onClose: () => void;
  mainMoneyPaise: number;
  onSubmit: (name: string, allocationStr: string) => void;
}) {
  const [name, setName] = useState('');
  const [allocation, setAllocation] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSave = () => {
    try {
      setError(null);
      if (!name.trim()) throw new DomainError('VALIDATION_ERROR', 'Category name is required.');
      if (allocation.trim()) inrToPaise(allocation);
      onSubmit(name, allocation);
      setName('');
      setAllocation('');
      onClose();
    } catch (e) {
      setError(e instanceof DomainError ? e.message : 'Invalid category input.');
    }
  };

  return (
    <SheetModal visible={visible} onClose={onClose} title="New Category">
      <Text style={styles.label}>Category Name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="e.g. Food, Travel, Bills"
        style={styles.input}
      />
      <Text style={styles.label}>
        Initial Allocation from Main ({formatInr(mainMoneyPaise as never)} available)
      </Text>
      <TextInput
        value={allocation}
        onChangeText={setAllocation}
        keyboardType="decimal-pad"
        placeholder="0 (optional)"
        style={styles.input}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
      <Pressable onPress={handleSave} style={styles.primaryBtn}>
        <Text style={styles.primaryBtnText}>Create Category</Text>
      </Pressable>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 20, 19, 0.42)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    backgroundColor: palette.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    maxHeight: '86%',
    borderWidth: 1,
    borderColor: palette.border,
    ...elevation.floating,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: palette.ink,
  },
  closeBtn: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    minHeight: 44,
    justifyContent: 'center',
  },
  closeText: {
    color: palette.inkMuted,
    fontWeight: '600',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.inkMuted,
    marginBottom: spacing.xs,
    marginTop: spacing.sm,
  },
  input: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
    color: palette.ink,
    backgroundColor: palette.canvas,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginVertical: spacing.xs,
  },
  chip: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: palette.canvas,
  },
  chipActive: {
    backgroundColor: palette.accent,
    borderColor: palette.accent,
  },
  chipText: {
    fontSize: 13,
    color: palette.ink,
    fontWeight: '500',
  },
  chipTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  errorText: {
    color: palette.red,
    fontSize: 13,
    marginTop: spacing.sm,
    fontWeight: '500',
  },
  primaryBtn: {
    backgroundColor: palette.accent,
    borderRadius: radii.sm,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: spacing.lg,
    minHeight: 48,
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
