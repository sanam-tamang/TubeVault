const KEY_DB_NAME = 'tubevault_keystore_v1';
const KEY_STORE = 'crypto_keys';
const KEY_ID = 'session_aes_gcm';

function openKeyStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(KEY_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEY_STORE)) {
        db.createObjectStore(KEY_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getOrCreateAesKey(): Promise<CryptoKey | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;

  const db = await openKeyStore();
  const existing = await new Promise<CryptoKey | null>((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, 'readonly');
    const req = tx.objectStore(KEY_STORE).get(KEY_ID);
    req.onsuccess = () => resolve((req.result as CryptoKey) || null);
    req.onerror = () => reject(req.error);
  });

  if (existing) {
    db.close();
    return existing;
  }

  // Non-extractable AES-GCM key stays inside browser IndexedDB keystore
  const newKey = await crypto.subtle.generateKey(
    {name: 'AES-GCM', length: 256},
    false,
    ['encrypt', 'decrypt'],
  );

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(KEY_STORE, 'readwrite');
    tx.objectStore(KEY_STORE).put(newKey, KEY_ID);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return newKey;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function encryptSessionToken(
  token: string,
): Promise<{ciphertext: string; iv: string} | null> {
  try {
    const key = await getOrCreateAesKey();
    if (!key) return null;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(token);
    const cipherBuf = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, encoded);
    return {
      ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
      iv: bytesToBase64(iv),
    };
  } catch {
    return null;
  }
}

export async function decryptSessionToken(
  ciphertext: string,
  ivB64: string,
): Promise<string | null> {
  try {
    const key = await getOrCreateAesKey();
    if (!key) return null;
    const iv = base64ToBytes(ivB64);
    const cipherBytes = base64ToBytes(ciphertext);
    const plainBuf = await crypto.subtle.decrypt(
      {name: 'AES-GCM', iv: new Uint8Array(iv)},
      key,
      new Uint8Array(cipherBytes),
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    return null;
  }
}
