export interface SqlExecutor {
  exec(sql: string): void;
}

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  colour TEXT,
  icon TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS friends (
  id TEXT PRIMARY KEY NOT NULL,
  display_name TEXT NOT NULL,
  phone TEXT,
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS loans (
  id TEXT PRIMARY KEY NOT NULL,
  friend_id TEXT NOT NULL REFERENCES friends(id) ON DELETE RESTRICT,
  principal_paise INTEGER NOT NULL,
  lent_at TEXT NOT NULL,
  due_at TEXT,
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_loans_friend_id ON loans(friend_id);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY NOT NULL,
  entry_type TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  occurred_at TEXT NOT NULL,
  category_id TEXT REFERENCES categories(id) ON DELETE RESTRICT,
  friend_id TEXT REFERENCES friends(id) ON DELETE RESTRICT,
  loan_id TEXT REFERENCES loans(id) ON DELETE RESTRICT,
  related_entry_id TEXT,
  title TEXT,
  merchant TEXT,
  note TEXT,
  is_reversed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ledger_occurred_at ON ledger_entries(occurred_at);
CREATE INDEX IF NOT EXISTS idx_ledger_category_id ON ledger_entries(category_id);
CREATE INDEX IF NOT EXISTS idx_ledger_friend_id ON ledger_entries(friend_id);
CREATE INDEX IF NOT EXISTS idx_ledger_entry_type ON ledger_entries(entry_type);
CREATE INDEX IF NOT EXISTS idx_ledger_loan_id ON ledger_entries(loan_id);

CREATE TABLE IF NOT EXISTS loan_repayments (
  id TEXT PRIMARY KEY NOT NULL,
  loan_id TEXT NOT NULL REFERENCES loans(id) ON DELETE RESTRICT,
  ledger_entry_id TEXT NOT NULL REFERENCES ledger_entries(id) ON DELETE RESTRICT,
  amount_paise INTEGER NOT NULL,
  paid_at TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_repayments_loan_id ON loan_repayments(loan_id);

CREATE TABLE IF NOT EXISTS attachments (
  id TEXT PRIMARY KEY NOT NULL,
  ledger_entry_id TEXT NOT NULL REFERENCES ledger_entries(id) ON DELETE CASCADE,
  file_uri TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_attachments_entry_id ON attachments(ledger_entry_id);

CREATE TABLE IF NOT EXISTS monthly_snapshots (
  id TEXT PRIMARY KEY NOT NULL,
  month TEXT NOT NULL UNIQUE,
  added_paise INTEGER NOT NULL,
  spent_paise INTEGER NOT NULL,
  removed_paise INTEGER NOT NULL,
  saved_paise INTEGER NOT NULL,
  month_end_available_paise INTEGER NOT NULL,
  opening_main_paise INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  id TEXT PRIMARY KEY NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'INR',
  backup_folder_uri TEXT,
  backup_folder_display_name TEXT,
  backup_time TEXT NOT NULL DEFAULT '21:30',
  retention_days INTEGER NOT NULL DEFAULT 7,
  last_backup_at TEXT,
  last_backup_status TEXT,
  fab_money_dock_edge TEXT NOT NULL DEFAULT 'right',
  fab_money_y INTEGER,
  fab_expense_dock_edge TEXT NOT NULL DEFAULT 'right',
  fab_expense_y INTEGER
);

CREATE TABLE IF NOT EXISTS kv_prefs (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
`;

export function initializeDatabaseSchema(executor: SqlExecutor): void {
  executor.exec(SCHEMA_SQL);
}
