import { NativeModules, Platform } from 'react-native';

interface NativeBackupModuleType {
  selectBackupFolder(): Promise<{ uri: string; displayName: string } | null>;
  scheduleDailyBackup(): Promise<void>;
  getBackupStatus(): Promise<{ lastBackupAt: string | null; scheduleNote: string }>;
}

const NativeBackupModule: NativeBackupModuleType | undefined =
  Platform.OS === 'android' ? NativeModules.BackupModule : undefined;

export async function selectNativeBackupFolder(): Promise<{
  uri: string;
  displayName: string;
} | null> {
  if (!NativeBackupModule) return null;
  return NativeBackupModule.selectBackupFolder();
}

export async function scheduleNativeDailyBackup(): Promise<void> {
  if (!NativeBackupModule) return;
  await NativeBackupModule.scheduleDailyBackup();
}

export async function getNativeBackupStatus(): Promise<{
  lastBackupAt: string | null;
  scheduleNote: string;
}> {
  if (!NativeBackupModule) {
    return {
      lastBackupAt: null,
      scheduleNote: 'Scheduled for around 9:30 PM (Android WorkManager)',
    };
  }
  return NativeBackupModule.getBackupStatus();
}
