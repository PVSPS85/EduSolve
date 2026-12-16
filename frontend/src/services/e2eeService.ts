import {
  KeyHelper,
  SessionBuilder,
  SessionCipher,
  SignalProtocolAddress,
} from '@privacyresearch/libsignal-protocol-typescript';
import { supabase } from '../lib/supabase';
import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
  SignalIndexedDbStore,
} from '../lib/e2eeStore';

export interface EncryptedAttachmentKeyMeta {
  keyB64: string;
  ivB64: string;
  sha256B64: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface DecryptedPayload {
  text: string;
  attachmentKey?: EncryptedAttachmentKeyMeta;
}

interface SignalEnvelope {
  v: 1;
  alg: 'signal_x3dh_dr';
  senderDeviceId: string;
  selfCopy?: { iv: string; ct: string };
  envelopes: Record<string, { type: number; body: string }>;
}

const storeCache = new Map<string, SignalIndexedDbStore>();

function getStore(userId: string): SignalIndexedDbStore {
  let s = storeCache.get(userId);
  if (!s) {
    s = new SignalIndexedDbStore(userId);
    storeCache.set(userId, s);
  }
  return s;
}

function binaryStringToArrayBuffer(str: string): ArrayBuffer {
  const buf = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) {
    buf[i] = str.charCodeAt(i) & 0xff;
  }
  return buf.buffer;
}

function arrayBufferToBinaryString(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

export const e2eeService = {
  async ensureDeviceRegistered(userId: string): Promise<string> {
    const store = getStore(userId);
    let deviceId = await store.getDeviceId();
    let identityKeyPair = await store.getIdentityKeyPair();
    let registrationId = await store.getLocalRegistrationId();
    let signedPreKey = await store.loadSignedPreKey(1);

    if (!deviceId || !identityKeyPair || !registrationId || !signedPreKey) {
      deviceId = deviceId || crypto.randomUUID();
      identityKeyPair = await KeyHelper.generateIdentityKeyPair();
      registrationId = KeyHelper.generateRegistrationId();
      const spk = await KeyHelper.generateSignedPreKey(identityKeyPair, 1);

      await store.setDeviceId(deviceId);
      await store.setIdentityKeyPair(identityKeyPair);
      await store.setLocalRegistrationId(registrationId);
      await store.storeSignedPreKey(spk.keyId, spk.keyPair);
      await store.getOrCreateSelfHistoryKey();

      const prekeyRows: Array<{
        user_id: string;
        device_id: string;
        key_id: number;
        public_key: string;
      }> = [];
      for (let i = 1; i <= 15; i += 1) {
        const pk = await KeyHelper.generatePreKey(i);
        await store.storePreKey(pk.keyId, pk.keyPair);
        prekeyRows.push({
          user_id: userId,
          device_id: deviceId,
          key_id: pk.keyId,
          public_key: arrayBufferToBase64(pk.keyPair.pubKey),
        });
      }

      const { error: devErr } = await supabase.from('user_e2ee_devices').upsert(
        {
          user_id: userId,
          device_id: deviceId,
          registration_id: registrationId,
          identity_public_key: arrayBufferToBase64(identityKeyPair.pubKey),
          signed_prekey_id: spk.keyId,
          signed_prekey_public: arrayBufferToBase64(spk.keyPair.pubKey),
          signed_prekey_signature: arrayBufferToBase64(spk.signature),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,device_id' },
      );
      if (devErr) throw new Error(`Failed to register E2EE device: ${devErr.message}`);

      const { error: pkErr } = await supabase
        .from('user_e2ee_prekeys')
        .upsert(prekeyRows, { onConflict: 'user_id,device_id,key_id' });
      if (pkErr) throw new Error(`Failed to publish E2EE prekeys: ${pkErr.message}`);
    }

    return deviceId;
  },

  async encryptMessage(
    senderUserId: string,
    participantUserIds: string[],
    payload: DecryptedPayload,
  ): Promise<{ body: string; senderDeviceId: string; encryptionVersion: 'signal_v1' }> {
    const senderDeviceId = await this.ensureDeviceRegistered(senderUserId);
    const store = getStore(senderUserId);
    const plaintextBytes = new TextEncoder().encode(JSON.stringify(payload));

    // Encrypt selfCopy with local non-exportable AES-GCM key so sender can read sent history on this device
    const selfKey = await store.getOrCreateSelfHistoryKey();
    const selfIv = crypto.getRandomValues(new Uint8Array(12));
    const selfCt = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: selfIv },
      selfKey,
      plaintextBytes,
    );

    const uniqueTargets = Array.from(new Set(participantUserIds)).filter(Boolean);
    const { data: targetDevices, error: devListErr } = await supabase
      .from('user_e2ee_devices')
      .select('user_id, device_id')
      .in('user_id', uniqueTargets);

    if (devListErr) {
      throw new Error(`Unable to fetch recipient E2EE devices: ${devListErr.message}`);
    }

    const envelopes: Record<string, { type: number; body: string }> = {};

    for (const target of targetDevices ?? []) {
      if (target.user_id === senderUserId && target.device_id === senderDeviceId) {
        continue; // Covered by selfCopy
      }
      const addressKey = `${target.user_id}:${target.device_id}`;
      const signalAddress = new SignalProtocolAddress(target.user_id, 1);
      const sessionId = `${target.user_id}.${target.device_id}`;
      // Use distinct SignalProtocolAddress per device by encoding device in name
      const deviceAddress = new SignalProtocolAddress(addressKey, 1);

      const existingSession = await store.loadSession(deviceAddress.toString());
      if (!existingSession) {
        const { data: bundles, error: bundleErr } = await supabase.rpc(
          'claim_e2ee_prekey_bundle',
          {
            p_target_user_id: target.user_id,
            p_device_id: target.device_id,
          },
        );
        if (bundleErr) {
          throw new Error(`Prekey bundle fetch failed: ${bundleErr.message}`);
        }
        const bundle = Array.isArray(bundles) ? bundles[0] : bundles;
        if (!bundle) continue;

        const builder = new SessionBuilder(store, deviceAddress);
        await builder.processPreKey({
          registrationId: bundle.registration_id,
          identityKey: base64ToArrayBuffer(bundle.identity_public_key),
          signedPreKey: {
            keyId: bundle.signed_prekey_id,
            publicKey: base64ToArrayBuffer(bundle.signed_prekey_public),
            signature: base64ToArrayBuffer(bundle.signed_prekey_signature),
          },
          ...(bundle.prekey_id && bundle.prekey_public
            ? {
                preKey: {
                  keyId: bundle.prekey_id,
                  publicKey: base64ToArrayBuffer(bundle.prekey_public),
                },
              }
            : {}),
        });
      }

      void signalAddress;
      void sessionId;
      const cipher = new SessionCipher(store, deviceAddress);
      const encrypted = await cipher.encrypt(plaintextBytes.buffer);
      if (encrypted.body) {
        envelopes[addressKey] = {
          type: encrypted.type,
          body: arrayBufferToBase64(binaryStringToArrayBuffer(encrypted.body)),
        };
      }
    }

    const envelope: SignalEnvelope = {
      v: 1,
      alg: 'signal_x3dh_dr',
      senderDeviceId,
      selfCopy: {
        iv: arrayBufferToBase64(selfIv.buffer),
        ct: arrayBufferToBase64(selfCt),
      },
      envelopes,
    };

    return {
      body: JSON.stringify(envelope),
      senderDeviceId,
      encryptionVersion: 'signal_v1',
    };
  },

  async decryptMessage(
    currentUserId: string,
    senderUserId: string,
    bodyStr: string | null,
    encryptionVersion?: string | null,
  ): Promise<{
    text: string;
    attachmentKey?: EncryptedAttachmentKeyMeta;
    isEncrypted: boolean;
    decryptError?: boolean;
  }> {
    if (!encryptionVersion) {
      return { text: bodyStr ?? '', isEncrypted: false };
    }
    if (!bodyStr) {
      return { text: '', isEncrypted: true };
    }

    try {
      const envelope = JSON.parse(bodyStr) as SignalEnvelope;
      const store = getStore(currentUserId);
      const localDeviceId = await this.ensureDeviceRegistered(currentUserId);

      // 1. Sender's own device decrypts selfCopy
      if (
        senderUserId === currentUserId &&
        envelope.senderDeviceId === localDeviceId &&
        envelope.selfCopy
      ) {
        const selfKey = await store.getOrCreateSelfHistoryKey();
        const ptBuf = await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: new Uint8Array(base64ToArrayBuffer(envelope.selfCopy.iv)) },
          selfKey,
          base64ToArrayBuffer(envelope.selfCopy.ct),
        );
        const parsed = JSON.parse(new TextDecoder().decode(ptBuf)) as DecryptedPayload;
        return { text: parsed.text, attachmentKey: parsed.attachmentKey, isEncrypted: true };
      }

      // 2. Recipient device decrypts its Signal envelope
      const myKey = `${currentUserId}:${localDeviceId}`;
      const item = envelope.envelopes?.[myKey];
      if (!item) {
        return {
          text: '[Encrypted message — not addressed to this device]',
          isEncrypted: true,
          decryptError: true,
        };
      }

      const senderAddress = new SignalProtocolAddress(
        `${senderUserId}:${envelope.senderDeviceId}`,
        1,
      );
      const cipher = new SessionCipher(store, senderAddress);
      const cipherBytes = arrayBufferToBinaryString(base64ToArrayBuffer(item.body));

      const ptBuf =
        item.type === 3
          ? await cipher.decryptPreKeyWhisperMessage(cipherBytes, 'binary')
          : await cipher.decryptWhisperMessage(cipherBytes, 'binary');

      const parsed = JSON.parse(new TextDecoder().decode(ptBuf)) as DecryptedPayload;
      return { text: parsed.text, attachmentKey: parsed.attachmentKey, isEncrypted: true };
    } catch {
      return {
        text: '[Encrypted message — unable to decrypt on this device]',
        isEncrypted: true,
        decryptError: true,
      };
    }
  },

  async encryptAttachmentFile(file: File): Promise<{
    encryptedBlob: Blob;
    keyMeta: EncryptedAttachmentKeyMeta;
  }> {
    const rawBuf = await file.arrayBuffer();
    const aesKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      true,
      ['encrypt', 'decrypt'],
    );
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encryptedBuf = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      aesKey,
      rawBuf,
    );
    const rawKey = await crypto.subtle.exportKey('raw', aesKey);
    const sha256 = await crypto.subtle.digest('SHA-256', rawBuf);

    return {
      encryptedBlob: new Blob([encryptedBuf], { type: 'application/octet-stream' }),
      keyMeta: {
        keyB64: arrayBufferToBase64(rawKey),
        ivB64: arrayBufferToBase64(iv.buffer),
        sha256B64: arrayBufferToBase64(sha256),
        originalName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
      },
    };
  },

  async decryptAttachmentBlob(
    encryptedUrl: string,
    keyMeta: EncryptedAttachmentKeyMeta,
  ): Promise<Blob> {
    const resp = await fetch(encryptedUrl);
    if (!resp.ok) throw new Error('Unable to download encrypted attachment.');
    const encBuf = await resp.arrayBuffer();
    const aesKey = await crypto.subtle.importKey(
      'raw',
      base64ToArrayBuffer(keyMeta.keyB64),
      { name: 'AES-GCM' },
      false,
      ['decrypt'],
    );
    const decBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(base64ToArrayBuffer(keyMeta.ivB64)) },
      aesKey,
      encBuf,
    );
    const digest = arrayBufferToBase64(await crypto.subtle.digest('SHA-256', decBuf));
    if (digest !== keyMeta.sha256B64) {
      throw new Error('Attachment integrity verification failed.');
    }
    return new Blob([decBuf], { type: keyMeta.mimeType });
  },

  async getSafetyNumber(currentUserId: string, otherUserId: string): Promise<string | null> {
    const { data } = await supabase
      .from('user_e2ee_devices')
      .select('user_id, identity_public_key')
      .in('user_id', [currentUserId, otherUserId])
      .order('updated_at', { ascending: false });

    const myKey = (data ?? []).find((d) => d.user_id === currentUserId)?.identity_public_key;
    const otherKey = (data ?? []).find((d) => d.user_id === otherUserId)?.identity_public_key;
    if (!myKey || !otherKey) return null;

    const sorted = [myKey, otherKey].sort().join('|');
    const digest = new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sorted)),
    );
    const digits = Array.from(digest.slice(0, 15))
      .map((b) => String(b % 100).padStart(2, '0'))
      .join('');
    return digits.match(/.{1,5}/g)?.join(' ') ?? digits;
  },
};
