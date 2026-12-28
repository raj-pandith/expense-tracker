import {
  computeBalancesFromLedger,
  LedgerRowLike,
  LoanRowLike,
  RepaymentRowLike,
} from '../../domain/calculations/balances';
import { decryptBackupPayload, encryptBackupPayload } from './crypto';

export const CURRENT_BACKUP_SCHEMA_VERSION = 1;

export interface BackupSnapshot {
  formatVersion: 1;
  schemaVersion: number;
  createdAt: string;
  includesAttachments: boolean;
  data: {
    categories: Array<{
      id: string;
      name: string;
      colour: string | null;
      icon: string | null;
      isArchived: boolean;
    }>;
    friends: Array<{
      id: string;
      displayName: string;
      phone: string | null;
      note: string | null;
    }>;
    loans: LoanRowLike[];
    ledgerEntries: LedgerRowLike[];
    loanRepayments: RepaymentRowLike[];
  };
}

export function createEncryptedBackup(snapshot: BackupSnapshot, passphrase: string): Uint8Array {
  validateBackupSnapshot(snapshot);
  return encryptBackupPayload(JSON.stringify(snapshot), passphrase);
}

export function parseAndValidateEncryptedBackup(
  bytes: Uint8Array,
  passphrase: string,
): BackupSnapshot {
  const jsonStr = decryptBackupPayload(bytes, passphrase);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    throw new Error('Decrypted backup payload is not valid JSON.');
  }
  const snapshot = parsed as BackupSnapshot;
  validateBackupSnapshot(snapshot);
  return snapshot;
}

export function validateBackupSnapshot(snapshot: BackupSnapshot): void {
  if (!snapshot || typeof snapshot !== 'object') {
    throw new Error('Invalid backup snapshot structure.');
  }
  if (snapshot.schemaVersion > CURRENT_BACKUP_SCHEMA_VERSION) {
    throw new Error(`Unsupported future backup schema version: ${snapshot.schemaVersion}`);
  }
  if (
    !snapshot.data ||
    !Array.isArray(snapshot.data.categories) ||
    !Array.isArray(snapshot.data.friends) ||
    !Array.isArray(snapshot.data.loans) ||
    !Array.isArray(snapshot.data.ledgerEntries) ||
    !Array.isArray(snapshot.data.loanRepayments)
  ) {
    throw new Error('Backup snapshot is missing required data collections.');
  }

  for (const entry of snapshot.data.ledgerEntries) {
    if (!Number.isInteger(entry.amountPaise) || entry.amountPaise <= 0) {
      throw new Error(`Invalid ledger entry amount in backup: ${entry.id}`);
    }
  }

  const balances = computeBalancesFromLedger(
    snapshot.data.ledgerEntries,
    snapshot.data.loans,
    snapshot.data.loanRepayments,
  );
  if (balances.mainMoneyPaise < 0 || balances.outstandingReceivablesPaise < 0) {
    throw new Error('Backup failed accounting balance invariant check.');
  }
}
