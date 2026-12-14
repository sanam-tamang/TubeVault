const IDB_NAME = 'tubevault_idb_v1';
const IDB_VERSION = 1;
const STORE_SQLITE = 'sqlite_store';
const STORE_HANDLES = 'handle_store';

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(IDB_NAME, IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_SQLITE)) {
        db.createObjectStore(STORE_SQLITE);
      }
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveSqliteBytesToIdb(bytes: Uint8Array): Promise<void> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SQLITE, 'readwrite');
    tx.objectStore(STORE_SQLITE).put(bytes, 'main_sqlite');
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function loadSqliteBytesFromIdb(): Promise<Uint8Array | null> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SQLITE, 'readonly');
    const req = tx.objectStore(STORE_SQLITE).get('main_sqlite');
    req.onsuccess = () => {
      db.close();
      const val = req.result;
      if (val instanceof Uint8Array) {
        resolve(val);
      } else if (val instanceof ArrayBuffer) {
        resolve(new Uint8Array(val));
      } else {
        resolve(null);
      }
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

export async function saveDirectoryHandleToIdb(
  handle: FileSystemDirectoryHandle | null,
): Promise<void> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HANDLES, 'readwrite');
    const store = tx.objectStore(STORE_HANDLES);
    if (handle) {
      store.put(handle, 'watched_folder');
    } else {
      store.delete('watched_folder');
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function loadDirectoryHandleFromIdb(): Promise<FileSystemDirectoryHandle | null> {
  const db = await openIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_HANDLES, 'readonly');
    const req = tx.objectStore(STORE_HANDLES).get('watched_folder');
    req.onsuccess = () => {
      db.close();
      resolve((req.result as FileSystemDirectoryHandle) || null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}
