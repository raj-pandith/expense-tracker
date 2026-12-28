import { gcm } from '@noble/ciphers/aes.js';
import { pbkdf2 } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

const MAGIC = new Uint8Array([0x45, 0x54, 0x42, 0x31]); // "ETB1"
const FORMAT_VERSION = 1;
const SALT_LEN = 16;
const NONCE_LEN = 12;
const PBKDF2_ITERATIONS = 100_000;

export class BackupCryptoError extends Error {
  constructor(
    public readonly code:
      | 'INVALID_FORMAT'
      | 'UNSUPPORTED_VERSION'
      | 'WRONG_PASSPHRASE_OR_CORRUPT'
      | 'EMPTY_PASSPHRASE',
    message: string,
  ) {
    super(message);
    this.name = 'BackupCryptoError';
  }
}

function randomBytes(length: number): Uint8Array {
  const out = new Uint8Array(length);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(out);
    return out;
  }
  for (let i = 0; i < length; i++) {
    out[i] = Math.floor(Math.random() * 256);
  }
  return out;
}

function deriveKey(passphrase: string, salt: Uint8Array): Uint8Array {
  if (!passphrase) {
    throw new BackupCryptoError('EMPTY_PASSPHRASE', 'Backup passphrase is required.');
  }
  const passBytes = new TextEncoder().encode(passphrase);
  return pbkdf2(sha256, passBytes, salt, { c: PBKDF2_ITERATIONS, dkLen: 32 });
}

export function encryptBackupPayload(jsonString: string, passphrase: string): Uint8Array {
  const salt = randomBytes(SALT_LEN);
  const nonce = randomBytes(NONCE_LEN);
  const key = deriveKey(passphrase, salt);
  const plaintext = new TextEncoder().encode(jsonString);
  const ciphertext = gcm(key, nonce).encrypt(plaintext);

  const output = new Uint8Array(4 + 1 + SALT_LEN + NONCE_LEN + ciphertext.length);
  output.set(MAGIC, 0);
  output[4] = FORMAT_VERSION;
  output.set(salt, 5);
  output.set(nonce, 5 + SALT_LEN);
  output.set(ciphertext, 5 + SALT_LEN + NONCE_LEN);
  return output;
}

export function decryptBackupPayload(bytes: Uint8Array, passphrase: string): string {
  const headerLen = 4 + 1 + SALT_LEN + NONCE_LEN;
  if (bytes.length <= headerLen + 16) {
    throw new BackupCryptoError('INVALID_FORMAT', 'Backup file is too small or invalid.');
  }
  for (let i = 0; i < 4; i++) {
    if (bytes[i] !== MAGIC[i]) {
      throw new BackupCryptoError('INVALID_FORMAT', 'Not a valid .etb backup file.');
    }
  }
  const version = bytes[4];
  if (version !== FORMAT_VERSION) {
    throw new BackupCryptoError(
      'UNSUPPORTED_VERSION',
      `Unsupported backup format version: ${version}`,
    );
  }

  const salt = bytes.slice(5, 5 + SALT_LEN);
  const nonce = bytes.slice(5 + SALT_LEN, headerLen);
  const ciphertext = bytes.slice(headerLen);
  const key = deriveKey(passphrase, salt);

  try {
    const plaintext = gcm(key, nonce).decrypt(ciphertext);
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new BackupCryptoError(
      'WRONG_PASSPHRASE_OR_CORRUPT',
      'Wrong passphrase or corrupted backup file.',
    );
  }
}
