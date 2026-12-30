import { NativeModules, Platform } from 'react-native';

interface NativeBackupModuleType {
  selectBackupFolder(): Promise<{ uri: string; displayName: string } | null>;
  saveBackupPassphrase(passphrase: string): Promise<boolean>;
  saveBackupFile(filename: string, base64Bytes: string): Promise<{ savedTo: string } | null>;
  pickBackupFile(): Promise<string | null>;
  scheduleDailyBackup(): Promise<void>;
  getBackupStatus(): Promise<{
    lastBackupAt: string | null;
    folderName?: string | null;
    scheduleNote: string;
  }>;
}

const NativeBackupModule: NativeBackupModuleType | undefined =
  Platform.OS === 'android' ? NativeModules.BackupModule : undefined;

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += B64_CHARS[(n >>> 18) & 63];
    out += B64_CHARS[(n >>> 12) & 63];
    out += i + 1 < bytes.length ? B64_CHARS[(n >>> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64_CHARS[n & 63] : '=';
  }
  return out;
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[\r\n=]/g, '');
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let idx = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = B64_CHARS.indexOf(clean[i]);
    const c1 = B64_CHARS.indexOf(clean[i + 1]);
    const c2 = i + 2 < clean.length ? B64_CHARS.indexOf(clean[i + 2]) : 0;
    const c3 = i + 3 < clean.length ? B64_CHARS.indexOf(clean[i + 3]) : 0;
    const n = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out[idx++] = (n >>> 16) & 255;
    if (i + 2 < clean.length) out[idx++] = (n >>> 8) & 255;
    if (i + 3 < clean.length) out[idx++] = n & 255;
  }
  return out;
}

export async function selectNativeBackupFolder(): Promise<{
  uri: string;
  displayName: string;
} | null> {
  if (!NativeBackupModule) return null;
  return NativeBackupModule.selectBackupFolder();
}

export async function saveNativeBackupPassphrase(passphrase: string): Promise<boolean> {
  if (!NativeBackupModule) return false;
  return NativeBackupModule.saveBackupPassphrase(passphrase);
}

export async function saveNativeBackupFile(
  filename: string,
  bytes: Uint8Array,
): Promise<{ savedTo: string } | null> {
  if (!NativeBackupModule) return null;
  return NativeBackupModule.saveBackupFile(filename, bytesToBase64(bytes));
}

export async function pickNativeBackupFile(): Promise<Uint8Array | null> {
  if (!NativeBackupModule) return null;
  const b64 = await NativeBackupModule.pickBackupFile();
  return b64 ? base64ToBytes(b64) : null;
}

export async function scheduleNativeDailyBackup(): Promise<void> {
  if (!NativeBackupModule) return;
  await NativeBackupModule.scheduleDailyBackup();
}

export async function getNativeBackupStatus(): Promise<{
  lastBackupAt: string | null;
  folderName?: string | null;
  scheduleNote: string;
}> {
  if (!NativeBackupModule) {
    return {
      lastBackupAt: null,
      folderName: null,
      scheduleNote: 'Scheduled for around 9:30 PM (Android WorkManager)',
    };
  }
  return NativeBackupModule.getBackupStatus();
}
