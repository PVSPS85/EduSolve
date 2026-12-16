import {
  Direction,
  KeyPairType,
  SessionRecordType,
  StorageType,
} from '@privacyresearch/libsignal-protocol-typescript';

function openDb(userId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(`edusolve_e2ee_${userId}`, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(userId: string, key: string): Promise<T | undefined> {
  const db = await openDb(userId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readonly');
    const req = tx.objectStore('kv').get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(userId: string, key: string, value: unknown): Promise<void> {
  const db = await openDb(userId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(userId: string, key: string): Promise<void> {
  const db = await openDb(userId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbKeysWithPrefix(userId: string, prefix: string): Promise<string[]> {
  const db = await openDb(userId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readonly');
    const req = tx.objectStore('kv').getAllKeys();
    req.onsuccess = () => {
      const keys = (req.result as string[]).filter((k) => typeof k === 'string' && k.startsWith(prefix));
      resolve(keys);
    };
    req.onerror = () => reject(req.error);
  });
}

export function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export class SignalIndexedDbStore implements StorageType {
  private userId: string;
  public keyChangeDetectedFor = new Set<string>();

  constructor(userId: string) {
    this.userId = userId;
  }

  async getDeviceId(): Promise<string | undefined> {
    return idbGet<string>(this.userId, 'deviceId');
  }

  async setDeviceId(deviceId: string): Promise<void> {
    await idbPut(this.userId, 'deviceId', deviceId);
  }

  async getOrCreateSelfHistoryKey(): Promise<CryptoKey> {
    const existing = await idbGet<CryptoKey>(this.userId, 'selfHistoryKey');
    if (existing) return existing;
    const key = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
    await idbPut(this.userId, 'selfHistoryKey', key);
    return key;
  }

  async getIdentityKeyPair(): Promise<KeyPairType | undefined> {
    const stored = await idbGet<{ pubKey: string; privKey: string }>(this.userId, 'identityKey');
    if (!stored) return undefined;
    return {
      pubKey: base64ToArrayBuffer(stored.pubKey),
      privKey: base64ToArrayBuffer(stored.privKey),
    };
  }

  async setIdentityKeyPair(pair: KeyPairType): Promise<void> {
    await idbPut(this.userId, 'identityKey', {
      pubKey: arrayBufferToBase64(pair.pubKey),
      privKey: arrayBufferToBase64(pair.privKey),
    });
  }

  async getLocalRegistrationId(): Promise<number | undefined> {
    return idbGet<number>(this.userId, 'registrationId');
  }

  async setLocalRegistrationId(id: number): Promise<void> {
    await idbPut(this.userId, 'registrationId', id);
  }

  async isTrustedIdentity(
    identifier: string,
    identityKey: ArrayBuffer,
    _direction: Direction,
  ): Promise<boolean> {
    const existing = await idbGet<string>(this.userId, `trustedIdentity:${identifier}`);
    const incoming = arrayBufferToBase64(identityKey);
    if (!existing) return true;
    if (existing !== incoming) {
      this.keyChangeDetectedFor.add(identifier);
      // Record key change warning while allowing explicit inspection via safety numbers
      return false;
    }
    return true;
  }

  async saveIdentity(encodedAddress: string, publicKey: ArrayBuffer): Promise<boolean> {
    const existing = await idbGet<string>(this.userId, `trustedIdentity:${encodedAddress}`);
    const incoming = arrayBufferToBase64(publicKey);
    await idbPut(this.userId, `trustedIdentity:${encodedAddress}`, incoming);
    if (existing && existing !== incoming) {
      this.keyChangeDetectedFor.add(encodedAddress);
      return true;
    }
    return false;
  }

  async loadPreKey(keyId: string | number): Promise<KeyPairType | undefined> {
    const stored = await idbGet<{ pubKey: string; privKey: string }>(
      this.userId,
      `25519KeypreKey:${keyId}`,
    );
    if (!stored) return undefined;
    return {
      pubKey: base64ToArrayBuffer(stored.pubKey),
      privKey: base64ToArrayBuffer(stored.privKey),
    };
  }

  async storePreKey(keyId: string | number, keyPair: KeyPairType): Promise<void> {
    await idbPut(this.userId, `25519KeypreKey:${keyId}`, {
      pubKey: arrayBufferToBase64(keyPair.pubKey),
      privKey: arrayBufferToBase64(keyPair.privKey),
    });
  }

  async removePreKey(keyId: string | number): Promise<void> {
    await idbDelete(this.userId, `25519KeypreKey:${keyId}`);
  }

  async loadSignedPreKey(keyId: string | number): Promise<KeyPairType | undefined> {
    const stored = await idbGet<{ pubKey: string; privKey: string }>(
      this.userId,
      `25519KeysignedKey:${keyId}`,
    );
    if (!stored) return undefined;
    return {
      pubKey: base64ToArrayBuffer(stored.pubKey),
      privKey: base64ToArrayBuffer(stored.privKey),
    };
  }

  async storeSignedPreKey(keyId: string | number, keyPair: KeyPairType): Promise<void> {
    await idbPut(this.userId, `25519KeysignedKey:${keyId}`, {
      pubKey: arrayBufferToBase64(keyPair.pubKey),
      privKey: arrayBufferToBase64(keyPair.privKey),
    });
  }

  async removeSignedPreKey(keyId: string | number): Promise<void> {
    await idbDelete(this.userId, `25519KeysignedKey:${keyId}`);
  }

  async loadSession(encodedAddress: string): Promise<SessionRecordType | undefined> {
    return idbGet<SessionRecordType>(this.userId, `session:${encodedAddress}`);
  }

  async storeSession(encodedAddress: string, record: SessionRecordType): Promise<void> {
    await idbPut(this.userId, `session:${encodedAddress}`, record);
  }

  async removeSession(encodedAddress: string): Promise<void> {
    await idbDelete(this.userId, `session:${encodedAddress}`);
  }

  async removeAllSessions(identifier: string): Promise<void> {
    const keys = await idbKeysWithPrefix(this.userId, `session:${identifier}.`);
    await Promise.all(keys.map((k) => idbDelete(this.userId, k)));
  }
}
