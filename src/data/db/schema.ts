import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const categories = sqliteTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  colour: text('colour'),
  icon: text('icon'),
  isArchived: integer('is_archived', { mode: 'boolean' }).notNull().default(false),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const friends = sqliteTable('friends', {
  id: text('id').primaryKey(),
  displayName: text('display_name').notNull(),
  phone: text('phone'),
  note: text('note'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const loans = sqliteTable(
  'loans',
  {
    id: text('id').primaryKey(),
    friendId: text('friend_id')
      .notNull()
      .references(() => friends.id, { onDelete: 'restrict' }),
    principalPaise: integer('principal_paise').notNull(),
    lentAt: text('lent_at').notNull(),
    dueAt: text('due_at'),
    note: text('note'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [index('idx_loans_friend_id').on(table.friendId)],
);

export const ledgerEntries = sqliteTable(
  'ledger_entries',
  {
    id: text('id').primaryKey(),
    entryType: text('entry_type').notNull(),
    amountPaise: integer('amount_paise').notNull(),
    occurredAt: text('occurred_at').notNull(),
    categoryId: text('category_id').references(() => categories.id, { onDelete: 'restrict' }),
    friendId: text('friend_id').references(() => friends.id, { onDelete: 'restrict' }),
    loanId: text('loan_id').references(() => loans.id, { onDelete: 'restrict' }),
    relatedEntryId: text('related_entry_id'),
    title: text('title'),
    merchant: text('merchant'),
    note: text('note'),
    isReversed: integer('is_reversed', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [
    index('idx_ledger_occurred_at').on(table.occurredAt),
    index('idx_ledger_category_id').on(table.categoryId),
    index('idx_ledger_friend_id').on(table.friendId),
    index('idx_ledger_entry_type').on(table.entryType),
    index('idx_ledger_loan_id').on(table.loanId),
  ],
);

export const loanRepayments = sqliteTable(
  'loan_repayments',
  {
    id: text('id').primaryKey(),
    loanId: text('loan_id')
      .notNull()
      .references(() => loans.id, { onDelete: 'restrict' }),
    ledgerEntryId: text('ledger_entry_id')
      .notNull()
      .references(() => ledgerEntries.id, { onDelete: 'restrict' }),
    amountPaise: integer('amount_paise').notNull(),
    paidAt: text('paid_at').notNull(),
    note: text('note'),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_repayments_loan_id').on(table.loanId)],
);

export const attachments = sqliteTable(
  'attachments',
  {
    id: text('id').primaryKey(),
    ledgerEntryId: text('ledger_entry_id')
      .notNull()
      .references(() => ledgerEntries.id, { onDelete: 'cascade' }),
    fileUri: text('file_uri').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => [index('idx_attachments_entry_id').on(table.ledgerEntryId)],
);

export const monthlySnapshots = sqliteTable('monthly_snapshots', {
  id: text('id').primaryKey(),
  month: text('month').notNull().unique(),
  addedPaise: integer('added_paise').notNull(),
  spentPaise: integer('spent_paise').notNull(),
  removedPaise: integer('removed_paise').notNull(),
  savedPaise: integer('saved_paise').notNull(),
  monthEndAvailablePaise: integer('month_end_available_paise').notNull(),
  openingMainPaise: integer('opening_main_paise').notNull(),
  createdAt: text('created_at').notNull(),
});

export const appSettings = sqliteTable('app_settings', {
  id: text('id').primaryKey(),
  currencyCode: text('currency_code').notNull().default('INR'),
  backupFolderUri: text('backup_folder_uri'),
  backupFolderDisplayName: text('backup_folder_display_name'),
  backupTime: text('backup_time').notNull().default('21:30'),
  retentionDays: integer('retention_days').notNull().default(7),
  lastBackupAt: text('last_backup_at'),
  lastBackupStatus: text('last_backup_status'),
  fabMoneyDockEdge: text('fab_money_dock_edge').notNull().default('right'),
  fabMoneyY: integer('fab_money_y'),
  fabExpenseDockEdge: text('fab_expense_dock_edge').notNull().default('right'),
  fabExpenseY: integer('fab_expense_y'),
});
