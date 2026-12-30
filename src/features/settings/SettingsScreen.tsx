import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFinance } from '../../data/FinanceProvider';
import { CleanupPreview } from '../../domain/services/cleanupService';
import { populateSeedData } from '../../domain/services/seedData';
import { CategoryBalance, DockEdge } from '../../domain/types';
import {
  BackupSnapshot,
  createEncryptedBackup,
  parseAndValidateEncryptedBackup,
} from '../../platform/backup/backupService';
import {
  getNativeBackupStatus,
  pickNativeBackupFile,
  saveNativeBackupFile,
  saveNativeBackupPassphrase,
  scheduleNativeDailyBackup,
  selectNativeBackupFolder,
} from '../../platform/backup/nativeBackupBridge';
import { makeManualBackupFilename } from '../../platform/backup/retention';
import { palette, radii, spacing } from '../../theme/tokens';
import { getOutdatedCutoffIso } from '../../utils/date';
import { asPaise, formatInr, inrToPaise, ZERO_PAISE } from '../../utils/money';

const DEFAULT_BACKUP_PASSPHRASE = 'Backup_passphrase';
const PASSPHRASE_STORAGE_KEY = 'expense_tracker_backup_passphrase_v1';

function loadInitialPassphrase(): string {
  if (Platform.OS === 'web' && typeof globalThis.localStorage !== 'undefined') {
    const saved = globalThis.localStorage.getItem(PASSPHRASE_STORAGE_KEY);
    if (saved && saved.trim()) return saved;
  }
  return DEFAULT_BACKUP_PASSPHRASE;
}

export function SettingsScreen({
  fabDock,
  onToggleFabDock,
}: {
  fabDock: DockEdge;
  onToggleFabDock: () => void;
}) {
  const { store, version, refresh } = useFinance();
  const [passphrase, setPassphrase] = useState<string>(loadInitialPassphrase);
  const [editingPassphrase, setEditingPassphrase] = useState(false);
  const [passphraseDraft, setPassphraseDraft] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<BackupSnapshot | null>(null);
  const [cleanupPreview, setCleanupPreview] = useState<CleanupPreview | null>(null);
  const [retentionMonthsInput, setRetentionMonthsInput] = useState<string>(() =>
    String(store.getOutdatedRetentionMonths()),
  );
  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<CategoryBalance | null>(null);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');
  const [editingTopUpInr, setEditingTopUpInr] = useState('');
  const [editingMainMoney, setEditingMainMoney] = useState(false);
  const [mainMoneyInput, setMainMoneyInput] = useState('');
  const [mainMoneyReason, setMainMoneyReason] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [nativeFolder, setNativeFolder] = useState<string | null>(null);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const activeCategories = store.listCategoryBalances();
  const mainMoneyPaise = store.getBalances().mainMoneyPaise;
  const retentionMonths = store.getOutdatedRetentionMonths();
  const hasOutdatedData =
    store.previewCleanup(getOutdatedCutoffIso(retentionMonths)).eligibleEntryCount > 0;
  void version;

  useEffect(() => {
    if (Platform.OS === 'android') {
      getNativeBackupStatus()
        .then((status) => {
          if (status.folderName) setNativeFolder(status.folderName);
          if (status.lastBackupAt) setLastBackupAt(status.lastBackupAt);
        })
        .catch(() => undefined);
    }
  }, []);

  const handleManualBackup = async () => {
    try {
      setErrorMsg(null);
      setStatusMsg(null);
      const snapshot = store.exportBackupSnapshot(false);
      const bytes = createEncryptedBackup(snapshot, passphrase);
      const filename = makeManualBackupFilename();

      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        setStatusMsg(`Downloaded encrypted backup: ${filename}`);
      } else {
        await saveNativeBackupPassphrase(passphrase);
        const saved = await saveNativeBackupFile(filename, bytes);
        if (saved) {
          setStatusMsg(`Saved encrypted backup "${filename}" to ${saved.savedTo}.`);
        } else {
          setStatusMsg('Backup save cancelled.');
        }
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Backup failed.');
    }
  };

  const handleBackupBytesPicked = async (bytes: Uint8Array) => {
    try {
      setErrorMsg(null);
      setStatusMsg(null);
      const snapshot = parseAndValidateEncryptedBackup(bytes, passphrase);
      setPendingRestore(snapshot);
    } catch (e) {
      setPendingRestore(null);
      setErrorMsg(e instanceof Error ? e.message : 'Invalid backup file or wrong passphrase.');
    }
  };

  const handleNativeFilePick = async () => {
    try {
      setErrorMsg(null);
      if (!passphrase.trim()) {
        setErrorMsg('Enter your backup password above before selecting a .etb file.');
        return;
      }
      const bytes = await pickNativeBackupFile();
      if (!bytes) return;
      await handleBackupBytesPicked(bytes);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not read backup file.');
    }
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    try {
      store.restoreFromSnapshot(pendingRestore);
      setPendingRestore(null);
      setStatusMsg('Backup restored successfully.');
      refresh();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Restore failed; existing data preserved.');
    }
  };

  const handleSelectFolder = async () => {
    try {
      setErrorMsg(null);
      const res = await selectNativeBackupFolder();
      if (res) {
        setNativeFolder(res.displayName);
        if (passphrase.trim()) {
          await saveNativeBackupPassphrase(passphrase);
        }
        await scheduleNativeDailyBackup();
        const status = await getNativeBackupStatus();
        if (status.lastBackupAt) setLastBackupAt(status.lastBackupAt);
        setStatusMsg(`Backup folder set to ${res.displayName}. ${status.scheduleNote}`);
      } else {
        setStatusMsg('SAF folder picker is available on Android development builds.');
      }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not select backup folder.');
    }
  };

  const handlePreviewCleanup = () => {
    setCleanupPreview(store.previewCleanup(getOutdatedCutoffIso(retentionMonths)));
  };

  const handleSaveRetentionMonths = () => {
    try {
      setErrorMsg(null);
      const parsed = Number.parseInt(retentionMonthsInput.trim(), 10);
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 120) {
        setErrorMsg('Enter a valid number of months (1 to 120).');
        return;
      }
      store.setOutdatedRetentionMonths(parsed);
      setCleanupPreview(null);
      setStatusMsg(`Outdated data threshold set to ${parsed} month(s).`);
      refresh();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not update retention months.');
    }
  };

  const handleConfirmCleanup = () => {
    if (!cleanupPreview) return;
    const res = store.executeCleanup(cleanupPreview.cutoffIso);
    setCleanupPreview(null);
    setStatusMsg(`Cleaned ${res.deletedCount} old record(s). Opening balance preserved.`);
    refresh();
  };

  const handleConfirmResetData = () => {
    try {
      setErrorMsg(null);
      store.resetAllData();
      setConfirmReset(false);
      setPendingDeleteCategory(null);
      setEditingCategoryId(null);
      setEditingCategoryName('');
      setEditingTopUpInr('');
      setEditingMainMoney(false);
      setMainMoneyInput('');
      setMainMoneyReason('');
      setCleanupPreview(null);
      setPendingRestore(null);
      setStatusMsg('All data has been reset.');
      refresh();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not reset data.');
    }
  };

  const handleSaveMainMoney = () => {
    try {
      setErrorMsg(null);
      const trimmed = mainMoneyInput.trim();
      const targetPaise =
        trimmed === '0' || trimmed === '0.0' || trimmed === '0.00'
          ? ZERO_PAISE
          : inrToPaise(trimmed);
      const delta = targetPaise - mainMoneyPaise;
      if (delta === 0) {
        setEditingMainMoney(false);
        return;
      }
      const note = mainMoneyReason.trim() || 'Main Money adjustment';
      if (delta > 0) {
        store.addMoney({ amountPaise: asPaise(delta), note });
      } else {
        store.removeMoney({ amountPaise: asPaise(-delta), reason: note });
      }
      setEditingMainMoney(false);
      setMainMoneyInput('');
      setMainMoneyReason('');
      setStatusMsg(`Main Money updated to ${formatInr(targetPaise)}.`);
      refresh();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not update Main Money.');
    }
  };

  const handleAddSeedData = () => {
    try {
      setErrorMsg(null);
      populateSeedData(store);
      setConfirmReset(false);
      setPendingDeleteCategory(null);
      setEditingCategoryId(null);
      setEditingCategoryName('');
      setEditingTopUpInr('');
      setCleanupPreview(null);
      setPendingRestore(null);
      setStatusMsg('Sample seed data added.');
      refresh();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not add seed data.');
    }
  };

  const handleSaveCategoryEdit = () => {
    if (!editingCategoryId) return;
    try {
      setErrorMsg(null);
      const target = activeCategories.find((c) => c.categoryId === editingCategoryId);
      const trimmedName = editingCategoryName.trim();
      if (!trimmedName) {
        throw new Error('Category name is required.');
      }

      const trimmedTopUp = editingTopUpInr.trim();
      const topUpPaise = trimmedTopUp ? inrToPaise(trimmedTopUp) : null;
      if (topUpPaise !== null && topUpPaise <= 0) {
        throw new Error('Top-up amount must be greater than zero.');
      }
      if (topUpPaise !== null && topUpPaise > mainMoneyPaise) {
        throw new Error('Insufficient Main Money for top-up.');
      }

      const renamed = target ? trimmedName !== target.name : true;
      if (renamed) {
        store.renameCategory(editingCategoryId, trimmedName);
      }
      if (topUpPaise !== null) {
        store.allocateToCategory({
          categoryId: editingCategoryId,
          amountPaise: topUpPaise,
          isTopUp: true,
        });
      }

      if (renamed && topUpPaise !== null) {
        setStatusMsg(
          `Renamed to "${trimmedName}" and topped up ${formatInr(topUpPaise)} from Main Money.`,
        );
      } else if (topUpPaise !== null) {
        setStatusMsg(`Topped up "${trimmedName}" with ${formatInr(topUpPaise)} from Main Money.`);
      } else if (renamed) {
        setStatusMsg(`Renamed category to "${trimmedName}".`);
      }

      setEditingCategoryId(null);
      setEditingCategoryName('');
      setEditingTopUpInr('');
      refresh();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not update category.');
    }
  };

  const handleSavePassphrase = async () => {
    try {
      setErrorMsg(null);
      const trimmed = passphraseDraft.trim();
      if (!trimmed) {
        setErrorMsg('Backup password cannot be empty.');
        return;
      }
      setPassphrase(trimmed);
      if (Platform.OS === 'web' && typeof globalThis.localStorage !== 'undefined') {
        globalThis.localStorage.setItem(PASSPHRASE_STORAGE_KEY, trimmed);
      } else {
        await saveNativeBackupPassphrase(trimmed);
      }
      setEditingPassphrase(false);
      setPassphraseDraft('');
      setStatusMsg('Backup password updated.');
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not update password.');
    }
  };

  const handleConfirmDeleteCategory = () => {
    if (!pendingDeleteCategory) return;
    try {
      setErrorMsg(null);
      const target = pendingDeleteCategory;
      const res = store.deleteCategory(target.categoryId);
      setPendingDeleteCategory(null);
      setStatusMsg(
        res.returnedPaise > 0
          ? `Deleted "${target.name}" and returned ${formatInr(res.returnedPaise)} to Main Money.`
          : `Deleted "${target.name}".`,
      );
      refresh();
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not delete category.');
    }
  };

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {statusMsg ? <Text style={styles.successBox}>{statusMsg}</Text> : null}
      {errorMsg ? <Text style={styles.errorBox}>{errorMsg}</Text> : null}

      {/* Backup & Restore */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="lock-closed-outline" size={17} color={palette.accent} />
          <Text style={styles.title}>Encrypted Backup & Restore (.etb)</Text>
        </View>
        <Text style={styles.copy}>
          Automatic backups run via Android WorkManager around 9:30 PM (best-effort) and retain 7
          daily files. Manual backups are kept until you delete them.
        </Text>
        {lastBackupAt ? (
          <Text style={styles.copy}>Last automatic backup: {lastBackupAt.slice(0, 16).replace('T', ' ')}</Text>
        ) : null}

        <View style={styles.categoryRow}>
          <View style={styles.categoryMeta}>
            <Text style={styles.label}>Backup Password</Text>
            <Text style={styles.copy}>
              {passphrase === DEFAULT_BACKUP_PASSPHRASE
                ? 'Default: Backup_passphrase'
                : 'Custom password set'}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              if (editingPassphrase) {
                setEditingPassphrase(false);
              } else {
                setPassphraseDraft(passphrase);
                setEditingPassphrase(true);
              }
            }}
            accessibilityRole="button"
            accessibilityLabel="Edit Backup Password"
            style={styles.editChip}
          >
            <Text style={styles.editChipText}>{editingPassphrase ? 'Cancel' : 'Edit'}</Text>
          </Pressable>
        </View>

        {editingPassphrase ? (
          <View style={styles.previewCard}>
            <Text style={styles.label}>New Backup Password</Text>
            <TextInput
              value={passphraseDraft}
              onChangeText={setPassphraseDraft}
              secureTextEntry
              placeholder="Enter password for encryption/restore"
              style={styles.input}
            />
            <View style={styles.btnRow}>
              <Pressable onPress={handleSavePassphrase} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Save</Text>
              </Pressable>
              <Pressable
                onPress={() => setEditingPassphrase(false)}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.btnRow}>
          <Pressable onPress={handleManualBackup} style={[styles.primaryBtn, styles.btnIconRow]}>
            <Ionicons name="cloud-download-outline" size={15} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Download Backup</Text>
          </Pressable>
          <Pressable onPress={handleSelectFolder} style={[styles.secondaryBtn, styles.btnIconRow]}>
            <Ionicons name="folder-open-outline" size={15} color={palette.ink} />
            <Text style={styles.secondaryBtnText}>
              {nativeFolder ? `Folder: ${nativeFolder}` : 'Select Backup Folder'}
            </Text>
          </Pressable>
        </View>

        {Platform.OS === 'web' ? (
          <View style={styles.restoreBox}>
            <Text style={styles.label}>Restore from .etb File (uses backup password above)</Text>
            <input
              type="file"
              accept=".etb"
              onChange={async (ev) => {
                const file = ev.target.files?.[0];
                if (!file) return;
                const buf = await file.arrayBuffer();
                await handleBackupBytesPicked(new Uint8Array(buf));
              }}
            />
          </View>
        ) : (
          <View style={styles.restoreBox}>
            <Text style={styles.label}>Restore from .etb File (uses backup password above)</Text>
            <Pressable onPress={handleNativeFilePick} style={styles.secondaryBtn}>
              <Text style={styles.secondaryBtnText}>Select .etb File to Restore</Text>
            </Pressable>
          </View>
        )}

        {pendingRestore ? (
          <View style={styles.previewCard}>
            <Text style={styles.previewTitle}>Restore Preview</Text>
            <Text style={styles.copy}>
              Created: {pendingRestore.createdAt.slice(0, 16).replace('T', ' ')}
            </Text>
            <Text style={styles.copy}>
              Categories: {pendingRestore.data.categories.length} · Entries:{' '}
              {pendingRestore.data.ledgerEntries.length} · Loans: {pendingRestore.data.loans.length}
            </Text>
            <View style={styles.btnRow}>
              <Pressable onPress={handleConfirmRestore} style={styles.dangerBtn}>
                <Text style={styles.primaryBtnText}>Confirm & Replace Data</Text>
              </Pressable>
              <Pressable onPress={() => setPendingRestore(null)} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      {/* Outdated Data Cleanup */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="time-outline" size={17} color={palette.accent} />
          <Text style={styles.title}>Outdated Data ({retentionMonths}-Month Cleanup)</Text>
        </View>
        <Text style={styles.copy}>
          Removes detailed entries older than {retentionMonths} month(s) while preserving opening
          balances and friend loan data. Older records are never removed automatically.
        </Text>

        <Text style={styles.label}>Maintain Non-Outdated Data (Months)</Text>
        <View style={styles.btnRow}>
          <TextInput
            value={retentionMonthsInput}
            onChangeText={setRetentionMonthsInput}
            keyboardType="number-pad"
            placeholder="e.g. 12"
            style={[styles.input, { flex: 1 }]}
          />
          <Pressable onPress={handleSaveRetentionMonths} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Save</Text>
          </Pressable>
        </View>

        <Pressable
          onPress={handlePreviewCleanup}
          style={[styles.secondaryBtn, styles.outdatedBtnWrap, hasOutdatedData && styles.outdatedBtnFocus]}
        >
          <Text style={styles.secondaryBtnText}>
            Scan Records Older Than {retentionMonths} Month(s)
          </Text>
          {hasOutdatedData ? <View style={styles.outdatedDot} /> : null}
        </Pressable>
        {hasOutdatedData ? (
          <Text style={styles.outdatedAlertText}>
            Outdated records found — review and remove them manually.
          </Text>
        ) : null}

        {cleanupPreview ? (
          <View style={styles.previewCard}>
            <Text style={styles.previewTitle}>Cleanup Preview</Text>
            <Text style={styles.copy}>
              Eligible entries to remove: {cleanupPreview.eligibleEntryCount}
            </Text>
            <Text style={styles.copy}>
              Protected unresolved loan entries: {cleanupPreview.protectedLoanEntryCount}
            </Text>
            <Text style={styles.copy}>
              Preserved opening balance: {formatInr(cleanupPreview.openingMainPaiseAtCutoff)}
            </Text>
            {cleanupPreview.eligibleEntryCount > 0 ? (
              <Pressable onPress={handleConfirmCleanup} style={styles.dangerBtn}>
                <Text style={styles.primaryBtnText}>Confirm Permanent Cleanup</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>

      {/* Main Money */}
      <View style={styles.card}>
        <View style={styles.categoryRow}>
          <View style={styles.categoryMeta}>
            <View style={styles.titleRow}>
              <Ionicons name="wallet-outline" size={17} color={palette.accent} />
              <Text style={styles.title}>Main Money</Text>
            </View>
            <Text style={styles.copy}>Current: {formatInr(mainMoneyPaise)}</Text>
          </View>
          <Pressable
            onPress={() => {
              if (editingMainMoney) {
                setEditingMainMoney(false);
              } else {
                setMainMoneyInput((mainMoneyPaise / 100).toFixed(2));
                setMainMoneyReason('');
                setEditingMainMoney(true);
              }
            }}
            accessibilityRole="button"
            accessibilityLabel="Edit Main Money"
            style={styles.editChip}
          >
            <Text style={styles.editChipText}>{editingMainMoney ? 'Cancel' : 'Edit'}</Text>
          </Pressable>
        </View>

        {editingMainMoney ? (
          <View style={styles.previewCard}>
            <Text style={styles.label}>New Main Money Amount (₹)</Text>
            <TextInput
              value={mainMoneyInput}
              onChangeText={setMainMoneyInput}
              keyboardType="decimal-pad"
              placeholder="e.g. 15000"
              style={styles.input}
            />
            <Text style={styles.label}>Reason / Note (optional)</Text>
            <TextInput
              value={mainMoneyReason}
              onChangeText={setMainMoneyReason}
              placeholder="e.g. Cash count correction"
              style={styles.input}
            />
            <View style={styles.btnRow}>
              <Pressable onPress={handleSaveMainMoney} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Save</Text>
              </Pressable>
              <Pressable onPress={() => setEditingMainMoney(false)} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      {/* Expense Categories */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="pricetags-outline" size={17} color={palette.accent} />
          <Text style={styles.title}>Expense Categories</Text>
        </View>
        <Text style={styles.copy}>
          Delete categories you no longer need. Any remaining balance returns to Main Money, and
          past transactions keep their history.
        </Text>

        {activeCategories.length === 0 ? (
          <Text style={styles.copy}>No active expense categories.</Text>
        ) : (
          <View style={styles.categoryList}>
            {activeCategories.map((cat) => {
              const isEditing = editingCategoryId === cat.categoryId;
              const isConfirming = pendingDeleteCategory?.categoryId === cat.categoryId;
              return (
                <View key={cat.categoryId} style={styles.categoryRowWrap}>
                  <View style={styles.categoryRow}>
                    <View style={styles.categoryMeta}>
                      <Text style={styles.categoryName}>{cat.name}</Text>
                      <Text style={styles.categorySub}>
                        Remaining: {formatInr(cat.remainingPaise)}
                      </Text>
                    </View>
                    <View style={styles.categoryActions}>
                      <Pressable
                        onPress={() => {
                          setPendingDeleteCategory(null);
                          if (isEditing) {
                            setEditingCategoryId(null);
                            setEditingCategoryName('');
                            setEditingTopUpInr('');
                          } else {
                            setEditingCategoryId(cat.categoryId);
                            setEditingCategoryName(cat.name);
                            setEditingTopUpInr('');
                          }
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${cat.name} category`}
                        style={styles.editChip}
                      >
                        <Text style={styles.editChipText}>
                          {isEditing ? 'Cancel' : 'Edit'}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          setEditingCategoryId(null);
                          setEditingCategoryName('');
                          setEditingTopUpInr('');
                          setPendingDeleteCategory(isConfirming ? null : cat);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`Delete ${cat.name} category`}
                        style={styles.deleteChip}
                      >
                        <Text style={styles.deleteChipText}>
                          {isConfirming ? 'Cancel' : 'Delete'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>

                  {isEditing ? (
                    <View style={styles.previewCard}>
                      <Text style={styles.previewTitle}>Edit "{cat.name}"</Text>
                      <Text style={styles.label}>Category Name</Text>
                      <TextInput
                        value={editingCategoryName}
                        onChangeText={setEditingCategoryName}
                        placeholder="Category name"
                        style={styles.input}
                      />
                      <Text style={styles.label}>
                        Top Up from Main Money (Available: {formatInr(mainMoneyPaise)})
                      </Text>
                      <TextInput
                        value={editingTopUpInr}
                        onChangeText={setEditingTopUpInr}
                        keyboardType="decimal-pad"
                        placeholder="Optional amount in ₹ (e.g. 500)"
                        style={styles.input}
                      />
                      <View style={styles.btnRow}>
                        <Pressable onPress={handleSaveCategoryEdit} style={styles.primaryBtn}>
                          <Text style={styles.primaryBtnText}>Save</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => {
                            setEditingCategoryId(null);
                            setEditingCategoryName('');
                            setEditingTopUpInr('');
                          }}
                          style={styles.secondaryBtn}
                        >
                          <Text style={styles.secondaryBtnText}>Cancel</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}

                  {isConfirming ? (
                    <View style={styles.previewCard}>
                      <Text style={styles.previewTitle}>Delete "{cat.name}"?</Text>
                      <Text style={styles.copy}>
                        {cat.remainingPaise > 0
                          ? `Remaining ${formatInr(cat.remainingPaise)} will be returned to Main Money.`
                          : 'This category will be removed from active lists.'}
                      </Text>
                      <View style={styles.btnRow}>
                        <Pressable
                          onPress={handleConfirmDeleteCategory}
                          style={styles.dangerBtn}
                        >
                          <Text style={styles.primaryBtnText}>Confirm Delete</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setPendingDeleteCategory(null)}
                          style={styles.secondaryBtn}
                        >
                          <Text style={styles.secondaryBtnText}>Keep</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* UI Preferences */}
      <View style={styles.card}>
        <View style={styles.titleRow}>
          <Ionicons name="options-outline" size={17} color={palette.accent} />
          <Text style={styles.title}>Preferences</Text>
        </View>
        <Text style={styles.copy}>Currency: INR (₹) · 100% Offline Local Storage</Text>
        <Pressable onPress={onToggleFabDock} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>
            Floating Actions Dock: {fabDock.toUpperCase()} (Tap to switch)
          </Text>
        </Pressable>
      </View>

      {/* Testing: Reset & Seed Data (dev builds only) */}
      {__DEV__ ? (
        <View style={styles.card}>
          <Text style={styles.title}>Testing Tools</Text>
          <Text style={styles.copy}>
            Load sample data for testing, or clear all categories, transactions, friends, and loans.
          </Text>
          {!confirmReset ? (
            <View style={styles.btnRow}>
              <Pressable onPress={handleAddSeedData} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Add Seed Data</Text>
              </Pressable>
              <Pressable onPress={() => setConfirmReset(true)} style={styles.dangerBtn}>
                <Text style={styles.primaryBtnText}>Reset All Data</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.previewCard}>
              <Text style={styles.previewTitle}>Reset all data?</Text>
              <Text style={styles.copy}>
                This permanently clears all local records and sets Main Money to ₹0.00.
              </Text>
              <View style={styles.btnRow}>
                <Pressable onPress={handleConfirmResetData} style={styles.dangerBtn}>
                  <Text style={styles.primaryBtnText}>Confirm Reset</Text>
                </Pressable>
                <Pressable onPress={() => setConfirmReset(false)} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: palette.canvas },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 110 },
  card: {
    backgroundColor: palette.surface,
    borderRadius: radii.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: palette.border,
    gap: spacing.sm,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  btnIconRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontSize: 16, fontWeight: '700', color: palette.ink },
  copy: { fontSize: 13, color: palette.inkMuted, lineHeight: 19 },
  label: { fontSize: 12, fontWeight: '600', color: palette.inkSubtle, marginTop: spacing.xs },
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
  btnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  primaryBtn: {
    backgroundColor: palette.accent,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.sm,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  secondaryBtn: {
    backgroundColor: palette.canvas,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.sm,
    alignSelf: 'flex-start',
  },
  secondaryBtnText: { color: palette.ink, fontWeight: '600', fontSize: 13 },
  dangerBtn: {
    backgroundColor: palette.red,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.sm,
    alignSelf: 'flex-start',
  },
  restoreBox: { marginTop: spacing.sm, gap: spacing.xs },
  categoryList: { gap: spacing.sm, marginTop: spacing.xs },
  categoryRowWrap: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radii.sm,
    padding: spacing.md,
    backgroundColor: palette.canvas,
    gap: spacing.xs,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  categoryMeta: { flex: 1, gap: 2 },
  categoryActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  categoryName: { fontSize: 14, fontWeight: '700', color: palette.ink },
  categorySub: { fontSize: 12, color: palette.inkMuted },
  editChip: {
    backgroundColor: palette.surfaceMuted,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  editChipText: { color: palette.ink, fontWeight: '600', fontSize: 12 },
  deleteChip: {
    backgroundColor: palette.redSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radii.sm,
  },
  deleteChipText: { color: palette.red, fontWeight: '700', fontSize: 12 },
  previewCard: {
    backgroundColor: palette.surfaceMuted,
    padding: spacing.md,
    borderRadius: radii.sm,
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  previewTitle: { fontSize: 14, fontWeight: '700', color: palette.ink },
  successBox: {
    backgroundColor: palette.greenSoft,
    color: palette.green,
    padding: spacing.md,
    borderRadius: radii.sm,
    fontSize: 13,
    fontWeight: '600',
  },
  errorBox: {
    backgroundColor: palette.redSoft,
    color: palette.red,
    padding: spacing.md,
    borderRadius: radii.sm,
    fontSize: 13,
    fontWeight: '600',
  },
  outdatedBtnWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  outdatedBtnFocus: {
    borderColor: palette.red,
  },
  outdatedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.red,
  },
  outdatedAlertText: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.red,
  },
});
