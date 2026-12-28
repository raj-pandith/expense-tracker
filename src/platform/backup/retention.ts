const DAILY_BACKUP_REGEX = /^ExpenseTracker_Backup_(\d{4}-\d{2}-\d{2})\.etb$/;

export function makeDailyBackupFilename(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `ExpenseTracker_Backup_${yyyy}-${mm}-${dd}.etb`;
}

export function makeManualBackupFilename(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `ExpenseTracker_Backup_${yyyy}-${mm}-${dd}_${hh}${min}${ss}.etb`;
}

/**
 * Returns only app-managed daily automatic backup filenames that exceed the
 * retention count (default 7). Manual backups and unrelated files are never returned.
 */
export function selectAutoBackupsToDelete(
  filenames: readonly string[],
  retentionDays: number = 7,
): string[] {
  const dailyFiles = filenames
    .map((name) => {
      const match = DAILY_BACKUP_REGEX.exec(name);
      return match ? { name, dateKey: match[1] } : null;
    })
    .filter((item): item is { name: string; dateKey: string } => item !== null)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  if (dailyFiles.length <= retentionDays) {
    return [];
  }
  return dailyFiles.slice(retentionDays).map((f) => f.name);
}
