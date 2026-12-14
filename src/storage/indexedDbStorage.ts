import type { BitynState } from '../domain/types';
import type { StorageAdapter } from './storageAdapter';

const DB_NAME = 'bityn_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const STATE_KEY = 'primary';
const LS_FALLBACK_KEY = 'bityn_state_v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function readFromLocalStorage(): BitynState | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as BitynState;
  } catch {
    return null;
  }
}

function writeToLocalStorage(state: BitynState): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in fallback mirror
  }
}

function clearLocalStorage(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(LS_FALLBACK_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Primary IndexedDB storage adapter with synchronous localStorage fallback mirror.
 * Guarantees data persistence across browser refreshes and graceful degradation
 * if IndexedDB is blocked (e.g., private browsing modes).
 */
export class IndexedDbStorageAdapter implements StorageAdapter {
  async load(): Promise<BitynState | null> {
    try {
      const db = await openDatabase();
      const result = await new Promise<BitynState | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STATE_KEY);
        req.onsuccess = () => resolve((req.result as BitynState | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (result) return result;
      return readFromLocalStorage();
    } catch {
      return readFromLocalStorage();
    }
  }

  async save(state: BitynState): Promise<void> {
    // Write to localStorage mirror immediately so abrupt refreshes never drop state
    writeToLocalStorage(state);

    try {
      const db = await openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(state, STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Fallback mirror already persisted state
    }
  }

  async clear(): Promise<void> {
    clearLocalStorage();
    try {
      const db = await openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(STATE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Ignore
    }
  }
}

export const defaultStorage: StorageAdapter = new IndexedDbStorageAdapter();
