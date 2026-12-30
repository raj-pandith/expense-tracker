import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AddCategoryModal, AddExpenseModal, AddMoneyModal } from './src/components/ActionModals';
import { AnimatedScreen, PressScale } from './src/components/AnimatedTransition';
import { FinanceProvider, useFinance } from './src/data/FinanceProvider';
import { DockEdge, YearMonth } from './src/domain/types';
import { FriendsScreen } from './src/features/friends/FriendsScreen';
import { HomeScreen } from './src/features/home/HomeScreen';
import { SettingsScreen } from './src/features/settings/SettingsScreen';
import { TransactionsScreen } from './src/features/transactions/TransactionsScreen';
import { elevation, palette, radii, spacing } from './src/theme/tokens';
import { getOutdatedCutoffIso } from './src/utils/date';
import { formatInr, inrToPaise } from './src/utils/money';

type TabKey = 'home' | 'transactions' | 'friends' | 'settings';

const TABS: Array<{
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}> = [
  { key: 'home', label: 'Overview', icon: 'grid-outline', activeIcon: 'grid' },
  { key: 'transactions', label: 'History', icon: 'receipt-outline', activeIcon: 'receipt' },
  { key: 'friends', label: 'Friends', icon: 'people-outline', activeIcon: 'people' },
  { key: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
];

function AppShell() {
  const { store, version, refresh } = useFinance();
  const [tab, setTab] = useState<TabKey>('home');
  const [txInitialMonth, setTxInitialMonth] = useState<YearMonth | undefined>(undefined);

  const [showAddMoney, setShowAddMoney] = useState(false);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [fabDock, setFabDock] = useState<DockEdge>('right');

  const balances = useMemo(() => store.getBalances(), [store, version]);
  const categories = useMemo(() => store.listCategoryBalances(), [store, version]);
  const hasOutdatedData = useMemo(() => {
    const months = store.getOutdatedRetentionMonths();
    return store.previewCleanup(getOutdatedCutoffIso(months)).eligibleEntryCount > 0;
  }, [store, version]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar style="dark" />

      {/* Editorial Header */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.brandOverline}>PERSONAL LEDGER</Text>
          <Text style={styles.appTitle}>
            {tab === 'home'
              ? 'Overview'
              : tab === 'transactions'
                ? 'Transactions'
                : tab === 'friends'
                  ? 'Friends & Lending'
                  : 'Settings & Backup'}
          </Text>
        </View>
      </View>

      {/* Animated Page Viewport */}
      <View style={styles.body}>
        <AnimatedScreen screenKey={tab}>
          {tab === 'home' ? (
            <HomeScreen
              onOpenNewCategory={() => setShowAddCategory(true)}
              onOpenTransactions={(month) => {
                setTxInitialMonth(month);
                setTab('transactions');
              }}
              onOpenFriends={() => setTab('friends')}
            />
          ) : null}

          {tab === 'transactions' ? <TransactionsScreen initialMonth={txInitialMonth} /> : null}
          {tab === 'friends' ? <FriendsScreen /> : null}
          {tab === 'settings' ? (
            <SettingsScreen
              fabDock={fabDock}
              onToggleFabDock={() => setFabDock((d) => (d === 'right' ? 'left' : 'right'))}
            />
          ) : null}
        </AnimatedScreen>

        {/* Tactile Dockable Floating Actions */}
        <View
          style={[
            styles.fabStack,
            fabDock === 'right' ? { right: spacing.lg } : { left: spacing.lg },
          ]}
        >
          <PressScale
            onPress={() => setShowAddMoney(true)}
            onLongPress={() => setFabDock((d) => (d === 'right' ? 'left' : 'right'))}
            style={[styles.fab, styles.fabMoney]}
            accessibilityLabel="Add Money"
          >
            <View style={styles.fabContent}>
              <Ionicons name="wallet-outline" size={16} color={palette.accent} />
              <Text style={styles.fabMoneyText}>Money</Text>
            </View>
          </PressScale>
          <PressScale
            onPress={() => setShowAddExpense(true)}
            onLongPress={() => setFabDock((d) => (d === 'right' ? 'left' : 'right'))}
            style={[styles.fab, styles.fabExpense]}
            accessibilityLabel="Add Expense"
          >
            <View style={styles.fabContent}>
              <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />
              <Text style={styles.fabExpenseText}>Expense</Text>
            </View>
          </PressScale>
        </View>
      </View>

      {/* Bottom Navigation Bar */}
      <View style={styles.bottomBar}>
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              style={styles.bottomTab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <View style={[styles.tabIndicator, active && styles.tabIndicatorActive]} />
              <View style={styles.tabLabelWrap}>
                <Ionicons
                  name={active ? t.activeIcon : t.icon}
                  size={18}
                  color={active ? palette.accent : palette.inkSubtle}
                />
                {t.key === 'friends' && balances.outstandingReceivablesPaise > 0 ? (
                  <View style={styles.tabRedDot} />
                ) : null}
                {t.key === 'settings' && hasOutdatedData ? (
                  <View style={styles.tabRedDot} />
                ) : null}
              </View>
              <Text style={[styles.bottomTabText, active && styles.bottomTabTextActive]}>
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <AddMoneyModal
        visible={showAddMoney}
        onClose={() => setShowAddMoney(false)}
        onSubmit={(amountStr, note) => {
          store.addMoney({ amountPaise: inrToPaise(amountStr), note: note || undefined });
          refresh();
        }}
      />

      <AddExpenseModal
        visible={showAddExpense}
        onClose={() => setShowAddExpense(false)}
        categories={categories}
        onSubmit={(input) => {
          store.recordExpense({
            amountPaise: inrToPaise(input.amountStr),
            categoryId: input.categoryId,
            title: input.title || undefined,
            merchant: input.merchant || undefined,
            note: input.note || undefined,
          });
          refresh();
        }}
      />

      <AddCategoryModal
        visible={showAddCategory}
        onClose={() => setShowAddCategory(false)}
        mainMoneyPaise={balances.mainMoneyPaise}
        onSubmit={(name, allocationStr) => {
          store.createCategory({
            name,
            initialAllocationPaise: allocationStr.trim() ? inrToPaise(allocationStr) : undefined,
          });
          refresh();
        }}
      />
    </SafeAreaView>
  );
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={[styles.safe, { padding: spacing.lg, justifyContent: 'center' }]}>
          <Text style={[styles.appTitle, { color: palette.red, marginBottom: spacing.sm }]}>
            Startup Error
          </Text>
          <Text style={{ color: palette.ink, fontSize: 14 }}>
            {this.state.error.message || String(this.state.error)}
          </Text>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppErrorBoundary>
        <FinanceProvider>
          <AppShell />
        </FinanceProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.canvas },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
    backgroundColor: palette.surface,
  },
  brandOverline: {
    fontSize: 10,
    fontWeight: '700',
    color: palette.inkSubtle,
    letterSpacing: 1.1,
  },
  appTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: palette.ink,
    letterSpacing: -0.4,
    marginTop: 1,
  },
  cashPill: {
    backgroundColor: palette.accentSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.sm,
    alignItems: 'flex-end',
  },
  cashPillLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: palette.accent,
    letterSpacing: 0.8,
  },
  cashPillVal: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.accentDark,
    fontVariant: ['tabular-nums'],
  },
  body: { flex: 1, position: 'relative' },
  fabStack: {
    position: 'absolute',
    bottom: spacing.lg,
    gap: spacing.sm,
  },
  fab: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderRadius: radii.pill,
    minHeight: 46,
    justifyContent: 'center',
    alignItems: 'center',
    ...elevation.floating,
  },
  fabMoney: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.accent,
  },
  fabContent: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  fabMoneyText: { color: palette.accent, fontWeight: '700', fontSize: 14 },
  fabExpense: {
    backgroundColor: palette.accent,
  },
  fabExpenseText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: palette.surface,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    paddingBottom: spacing.xs,
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    paddingBottom: 10,
    minHeight: 50,
    justifyContent: 'flex-start',
  },
  tabIndicator: {
    width: 28,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'transparent',
    marginBottom: 8,
  },
  tabIndicatorActive: {
    backgroundColor: palette.accent,
  },
  bottomTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.inkSubtle,
  },
  bottomTabTextActive: {
    color: palette.accent,
    fontWeight: '700',
  },
  tabLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tabRedDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: palette.red,
  },
});
