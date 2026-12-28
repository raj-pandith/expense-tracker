import { describe, expect, it } from 'vitest';
import {
  BackupSnapshot,
  createEncryptedBackup,
  parseAndValidateEncryptedBackup,
} from '../../src/platform/backup/backupService';
import { BackupCryptoError } from '../../src/platform/backup/crypto';
import {
  makeDailyBackupFilename,
  makeManualBackupFilename,
  selectAutoBackupsToDelete,
} from '../../src/platform/backup/retention';
import { buildMonthlyReportHtml } from '../../src/platform/pdf/reportHtml';
import { asPaise } from '../../src/utils/money';

describe('Backup encryption, validation, retention & PDF report', () => {
  const sampleSnapshot: BackupSnapshot = {
    formatVersion: 1,
    schemaVersion: 1,
    createdAt: '2026-12-28T16:00:00.000Z',
    includesAttachments: false,
    data: {
      categories: [{ id: 'cat_1', name: 'Food', colour: null, icon: null, isArchived: false }],
      friends: [],
      loans: [],
      ledgerEntries: [
        {
          id: 'led_1',
          entryType: 'MONEY_ADDED',
          amountPaise: 2000000,
          occurredAt: '2026-12-01T10:00:00.000Z',
          categoryId: null,
          friendId: null,
          loanId: null,
          isReversed: false,
        },
      ],
      loanRepayments: [],
    },
  };

  it('encrypts and decrypts .etb backup with correct passphrase', () => {
    const encrypted = createEncryptedBackup(sampleSnapshot, 'strong-pass-123');
    const restored = parseAndValidateEncryptedBackup(encrypted, 'strong-pass-123');
    expect(restored.data.ledgerEntries[0].amountPaise).toBe(2000000);
  });

  it('rejects wrong passphrase and corrupted bytes without mutating state', () => {
    const encrypted = createEncryptedBackup(sampleSnapshot, 'correct-pass');

    expect(() => parseAndValidateEncryptedBackup(encrypted, 'wrong-pass')).toThrow(
      BackupCryptoError,
    );

    const corrupted = new Uint8Array(encrypted);
    corrupted[corrupted.length - 1] ^= 0xff;
    expect(() => parseAndValidateEncryptedBackup(corrupted, 'correct-pass')).toThrow(
      BackupCryptoError,
    );
  });

  it('rejects unsupported future schema versions', () => {
    const futureSnapshot: BackupSnapshot = { ...sampleSnapshot, schemaVersion: 99 };
    expect(() => createEncryptedBackup(futureSnapshot, 'pass')).toThrow(/Unsupported future/);
  });

  it('keeps latest 7 automatic daily backups and never deletes manual or unrelated files', () => {
    const files = [
      'ExpenseTracker_Backup_2026-12-20.etb',
      'ExpenseTracker_Backup_2026-12-21.etb',
      'ExpenseTracker_Backup_2026-12-22.etb',
      'ExpenseTracker_Backup_2026-12-23.etb',
      'ExpenseTracker_Backup_2026-12-24.etb',
      'ExpenseTracker_Backup_2026-12-25.etb',
      'ExpenseTracker_Backup_2026-12-26.etb',
      'ExpenseTracker_Backup_2026-12-27.etb',
      'ExpenseTracker_Backup_2026-12-28.etb',
      'ExpenseTracker_Backup_2026-12-01_142010.etb', // manual
      'MyNotes.txt', // unrelated
    ];

    const toDelete = selectAutoBackupsToDelete(files, 7);
    expect(toDelete).toEqual([
      'ExpenseTracker_Backup_2026-12-21.etb',
      'ExpenseTracker_Backup_2026-12-20.etb',
    ]);
    expect(makeDailyBackupFilename(new Date('2026-12-28T21:30:00'))).toBe(
      'ExpenseTracker_Backup_2026-12-28.etb',
    );
    expect(makeManualBackupFilename(new Date('2026-12-28T21:30:05'))).toBe(
      'ExpenseTracker_Backup_2026-12-28_213005.etb',
    );
  });

  it('builds offline PDF HTML report matching exact INR totals', () => {
    const html = buildMonthlyReportHtml({
      month: '2026-12',
      summary: {
        month: '2026-12',
        addedPaise: asPaise(2000000),
        spentPaise: asPaise(500000),
        removedPaise: asPaise(0),
        savedPaise: asPaise(1500000),
        monthEndAvailablePaise: asPaise(1500000),
      },
      categories: [],
      entries: [],
      generatedAt: '2026-12-28 16:50',
    });

    expect(html).toContain('₹20,000.00');
    expect(html).toContain('₹5,000.00');
    expect(html).toContain('₹15,000.00');
  });
});
