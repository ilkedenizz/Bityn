import type { BitynState } from '../domain/types';
import { inspectAndValidateBackup, threeWayMergeBitynStates } from '../utils/backup';
import type {
  StorageAdapter,
  StorageLoadResult,
  StorageSaveOptions,
  StorageSaveResult,
  StorageSyncEvent,
} from './storageAdapter';

const DB_NAME = 'bityn_db';
const DB_VERSION = 1;
const STORE_NAME = 'app_state';
const STATE_KEY = 'primary';
const META_KEY = 'meta';
export const LS_FALLBACK_KEY = 'bityn_state_v1';
export const LS_META_KEY = 'bityn_ls_meta_v1';
export const LS_SYNC_KEY = 'bityn_sync_meta_v1';
const BROADCAST_CHANNEL_NAME = 'bityn_state_sync_v1';

interface StoreRecordMeta {
  revision: number;
  savedAt: string;
  tabId: string;
}

interface SyncEnvelopeMeta extends StorageSyncEvent {
  idbRevision?: number;
  lsRevision?: number;
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err) return err;
  return fallback;
}

function safeStringifyRaw(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function cloneState(state: BitynState): BitynState {
  return JSON.parse(JSON.stringify(state)) as BitynState;
}

function parseRecordMeta(raw: unknown): StoreRecordMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<StoreRecordMeta>;
  if (
    typeof obj.revision === 'number' &&
    Number.isFinite(obj.revision) &&
    typeof obj.savedAt === 'string' &&
    typeof obj.tabId === 'string'
  ) {
    return {
      revision: obj.revision,
      savedAt: obj.savedAt,
      tabId: obj.tabId,
    };
  }
  return null;
}

function readSyncMetaFromLocalStorage(): SyncEnvelopeMeta | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LS_SYNC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SyncEnvelopeMeta>;
    if (
      typeof parsed.revision === 'number' &&
      typeof parsed.updatedAt === 'string' &&
      typeof parsed.tabId === 'string'
    ) {
      return {
        tabId: parsed.tabId,
        updatedAt: parsed.updatedAt,
        revision: parsed.revision,
        idbRevision: typeof parsed.idbRevision === 'number' ? parsed.idbRevision : undefined,
        lsRevision: typeof parsed.lsRevision === 'number' ? parsed.lsRevision : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function readLsMetaFromLocalStorage(): StoreRecordMeta | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LS_META_KEY);
    if (!raw) return null;
    return parseRecordMeta(JSON.parse(raw));
  } catch {
    return null;
  }
}

function generateTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tab_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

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

function readRawFromLocalStorage(): { raw: string | null; error?: string } {
  try {
    if (typeof localStorage === 'undefined') return { raw: null };
    return { raw: localStorage.getItem(LS_FALLBACK_KEY) };
  } catch (err) {
    return { raw: null, error: getErrorMessage(err, 'Unable to read localStorage.') };
  }
}

function writeToLocalStorage(
  serialized: string,
  meta: StoreRecordMeta,
): {
  ok: boolean;
  quotaExceeded: boolean;
  error?: string;
} {
  try {
    if (typeof localStorage === 'undefined') {
      return { ok: false, quotaExceeded: false, error: 'localStorage unavailable' };
    }
    localStorage.setItem(LS_FALLBACK_KEY, serialized);
    try {
      localStorage.setItem(LS_META_KEY, JSON.stringify(meta));
    } catch {
      // Meta key is tiny; if it fails we still persisted primary payload
    }
    return { ok: true, quotaExceeded: false };
  } catch (err) {
    const quotaExceeded = isQuotaError(err);
    return {
      ok: false,
      quotaExceeded,
      error: quotaExceeded
        ? 'Browser localStorage quota exceeded.'
        : getErrorMessage(err, 'Failed to write to localStorage.'),
    };
  }
}

function clearLocalStorage(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(LS_FALLBACK_KEY);
    localStorage.removeItem(LS_META_KEY);
  } catch {
    // Ignore cleanup errors when storage is blocked
  }
}

function validateStoredRaw(
  raw: string,
): { ok: true; state: BitynState } | { ok: false; error: string } {
  const inspected = inspectAndValidateBackup(raw);
  if (inspected.ok) {
    return { ok: true, state: inspected.state };
  }
  return { ok: false, error: inspected.error };
}

/**
 * Primary IndexedDB storage adapter with synchronous localStorage fallback mirror,
 * per-store revision tracking, corruption protection (never silently overwrites corrupted
 * data or silently restores stale fallbacks), explicit write error reporting,
 * serialized write queueing, and conflict-safe 3-way multi-tab synchronization.
 */
export class IndexedDbStorageAdapter implements StorageAdapter {
  readonly tabId: string;
  private lastKnownRevision = 0;
  private lastSyncedState: BitynState | null = null;
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(tabId: string = generateTabId()) {
    this.tabId = tabId;
  }

  private async readFromIndexedDb(): Promise<{
    available: boolean;
    found: boolean;
    value: unknown;
    meta: StoreRecordMeta | null;
    error?: string;
  }> {
    try {
      const db = await openDatabase();
      try {
        const { value, meta } = await new Promise<{
          value: unknown;
          meta: StoreRecordMeta | null;
        }>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const reqState = store.get(STATE_KEY);
          const reqMeta = store.get(META_KEY);
          let stateVal: unknown = undefined;
          let metaVal: unknown = undefined;
          let doneCount = 0;
          const checkDone = () => {
            doneCount += 1;
            if (doneCount === 2) {
              resolve({ value: stateVal, meta: parseRecordMeta(metaVal) });
            }
          };
          reqState.onsuccess = () => {
            stateVal = reqState.result;
            checkDone();
          };
          reqMeta.onsuccess = () => {
            metaVal = reqMeta.result;
            checkDone();
          };
          reqState.onerror = () =>
            reject(reqState.error ?? new Error('IndexedDB read failed'));
          reqMeta.onerror = () => {
            metaVal = null;
            checkDone();
          };
        });
        return {
          available: true,
          found: value !== undefined && value !== null,
          value,
          meta,
        };
      } finally {
        db.close();
      }
    } catch (err) {
      return {
        available: false,
        found: false,
        value: null,
        meta: null,
        error: getErrorMessage(err, 'IndexedDB unavailable'),
      };
    }
  }

  private async writeToIndexedDb(
    state: BitynState,
    meta: StoreRecordMeta,
  ): Promise<{
    ok: boolean;
    quotaExceeded: boolean;
    error?: string;
  }> {
    try {
      const db = await openDatabase();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.put(state, STATE_KEY);
          store.put(meta, META_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
          tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
        });
        return { ok: true, quotaExceeded: false };
      } finally {
        db.close();
      }
    } catch (err) {
      const quotaExceeded = isQuotaError(err);
      return {
        ok: false,
        quotaExceeded,
        error: quotaExceeded
          ? 'Browser IndexedDB storage quota exceeded.'
          : getErrorMessage(err, 'Failed to write to IndexedDB.'),
      };
    }
  }

  private notifyOtherTabs(event: SyncEnvelopeMeta): void {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        ch.postMessage({
          tabId: event.tabId,
          updatedAt: event.updatedAt,
          revision: event.revision,
        } satisfies StorageSyncEvent);
        ch.close();
      }
    } catch {
      // BroadcastChannel unavailable or blocked; storage event fallback below handles it
    }

    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LS_SYNC_KEY, JSON.stringify(event));
      }
    } catch {
      // Ignore sync metadata quota errors
    }
  }

  private async inspectLatestStoredState(): Promise<{
    result: StorageLoadResult;
    revision: number;
    lastWriterTabId: string | null;
  }> {
    const idb = await this.readFromIndexedDb();
    const ls = readRawFromLocalStorage();
    const lsMeta = readLsMetaFromLocalStorage();
    const syncMeta = readSyncMetaFromLocalStorage();

    const idbRev = idb.meta?.revision ?? 0;
    const lsRev = lsMeta?.revision ?? 0;
    const knownMaxRev = Math.max(
      idbRev,
      lsRev,
      syncMeta?.revision ?? 0,
      syncMeta?.idbRevision ?? 0,
      syncMeta?.lsRevision ?? 0,
    );

    const idbRaw = idb.found ? safeStringifyRaw(idb.value) : null;
    const idbValid = idbRaw !== null ? validateStoredRaw(idbRaw) : null;
    const lsValid = ls.raw !== null ? validateStoredRaw(ls.raw) : null;

    // 1. Both stores have valid data -> always pick the strictly newer revision!
    if (idbValid?.ok && lsValid?.ok) {
      if (lsRev > idbRev) {
        return {
          result: {
            status: 'ok',
            state: lsValid.state,
            source: 'localstorage',
            warning:
              'Loaded newer changes from localStorage fallback after a previous IndexedDB write interruption.',
          },
          revision: Math.max(knownMaxRev, lsRev),
          lastWriterTabId: lsMeta?.tabId ?? syncMeta?.tabId ?? null,
        };
      }
      return {
        result: { status: 'ok', state: idbValid.state, source: 'indexeddb' },
        revision: Math.max(knownMaxRev, idbRev),
        lastWriterTabId: idb.meta?.tabId ?? syncMeta?.tabId ?? null,
      };
    }

    // 2. IndexedDB has data, and it's valid (localStorage empty or invalid)
    if (idbValid?.ok) {
      return {
        result: { status: 'ok', state: idbValid.state, source: 'indexeddb' },
        revision: Math.max(knownMaxRev, idbRev),
        lastWriterTabId: idb.meta?.tabId ?? syncMeta?.tabId ?? null,
      };
    }

    // 3. IndexedDB has CORRUPTED / incompatible data
    if (idb.found && idbValid && !idbValid.ok) {
      if (lsValid?.ok) {
        const knownIdbRev = Math.max(idbRev, syncMeta?.idbRevision ?? 0);
        const lsIsStale = knownIdbRev > 0 && lsRev < knownIdbRev;

        if (!lsIsStale) {
          // localStorage mirror is up-to-date -> safe seamless recovery
          return {
            result: {
              status: 'ok',
              state: lsValid.state,
              source: 'localstorage',
              warning:
                'Primary IndexedDB record appeared corrupted; recovered cleanly from up-to-date localStorage mirror.',
            },
            revision: Math.max(knownMaxRev, lsRev),
            lastWriterTabId: lsMeta?.tabId ?? syncMeta?.tabId ?? null,
          };
        }

        // localStorage mirror is STALE (missed newer IDB writes, e.g. due to quota):
        // Do NOT silently overwrite corrupted IndexedDB; surface Recovery View with BOTH
        // raw IndexedDB export AND explicit option to restore the older localStorage copy!
        return {
          result: {
            status: 'corrupted',
            source: 'indexeddb',
            error: `${idbValid.error} (An older localStorage fallback snapshot is also available below.)`,
            rawData: idbRaw!,
            fallbackState: lsValid.state,
            fallbackSavedAt: lsMeta?.savedAt ?? null,
          },
          revision: knownMaxRev,
          lastWriterTabId: syncMeta?.tabId ?? null,
        };
      }

      return {
        result: {
          status: 'corrupted',
          source: 'indexeddb',
          error: idbValid.error,
          rawData: idbRaw!,
        },
        revision: knownMaxRev,
        lastWriterTabId: syncMeta?.tabId ?? null,
      };
    }

    // 4. IndexedDB empty or unavailable; inspect localStorage fallback
    if (ls.raw !== null && lsValid) {
      if (lsValid.ok) {
        return {
          result: {
            status: 'ok',
            state: lsValid.state,
            source: 'localstorage',
            ...(idb.error && !idb.available
              ? {
                  warning: `IndexedDB unavailable (${idb.error}); running on localStorage mirror.`,
                }
              : {}),
          },
          revision: Math.max(knownMaxRev, lsRev),
          lastWriterTabId: lsMeta?.tabId ?? syncMeta?.tabId ?? null,
        };
      }

      return {
        result: {
          status: 'corrupted',
          source: 'localstorage',
          error: lsValid.error,
          rawData: ls.raw,
        },
        revision: knownMaxRev,
        lastWriterTabId: syncMeta?.tabId ?? null,
      };
    }

    return {
      result: { status: 'empty' },
      revision: knownMaxRev,
      lastWriterTabId: syncMeta?.tabId ?? null,
    };
  }

  async loadDetailed(): Promise<StorageLoadResult> {
    const inspected = await this.inspectLatestStoredState();
    this.lastKnownRevision = inspected.revision;
    if (inspected.result.status === 'ok') {
      this.lastSyncedState = cloneState(inspected.result.state);
    } else if (inspected.result.status === 'empty') {
      this.lastSyncedState = null;
    }
    return inspected.result;
  }

  async load(): Promise<BitynState | null> {
    const detailed = await this.loadDetailed();
    return detailed.status === 'ok' ? detailed.state : null;
  }

  async saveDetailed(
    state: BitynState,
    options?: StorageSaveOptions,
  ): Promise<StorageSaveResult> {
    const runSave = async (): Promise<StorageSaveResult> => {
      let stateToPersist = state;
      let mergedConflict = false;
      let latestRev = this.lastKnownRevision;

      // Cross-tab stale-write guard: detect if another tab persisted a newer revision
      // since this tab last loaded or saved, and perform a conflict-safe 3-way merge!
      if (!options?.skipConflictMerge) {
        const remote = await this.inspectLatestStoredState();
        latestRev = Math.max(this.lastKnownRevision, remote.revision);
        const anotherTabWroteNewer =
          remote.result.status === 'ok' &&
          remote.revision > this.lastKnownRevision &&
          remote.lastWriterTabId !== this.tabId;

        if (anotherTabWroteNewer && remote.result.status === 'ok') {
          stateToPersist = threeWayMergeBitynStates(
            this.lastSyncedState,
            state,
            remote.result.state,
          );
          mergedConflict = true;
        }
      }

      let serialized: string;
      try {
        serialized = JSON.stringify(stateToPersist);
      } catch (err) {
        return {
          ok: false,
          indexedDbOk: false,
          localStorageOk: false,
          quotaExceeded: false,
          error: getErrorMessage(err, 'Could not serialize application state.'),
        };
      }

      const prevSync = readSyncMetaFromLocalStorage();
      latestRev = Math.max(
        latestRev,
        prevSync?.revision ?? 0,
        prevSync?.idbRevision ?? 0,
        prevSync?.lsRevision ?? 0,
      );

      const nextRevision = latestRev + 1;
      const savedAt = new Date().toISOString();
      const meta: StoreRecordMeta = {
        revision: nextRevision,
        savedAt,
        tabId: this.tabId,
      };

      // Mirror to localStorage immediately for abrupt refresh resilience
      const lsRes = writeToLocalStorage(serialized, meta);
      // Persist to primary IndexedDB store atomically with meta
      const idbRes = await this.writeToIndexedDb(stateToPersist, meta);

      const ok = idbRes.ok || lsRes.ok;
      const quotaExceeded = idbRes.quotaExceeded || lsRes.quotaExceeded;

      if (ok) {
        this.lastKnownRevision = nextRevision;
        this.lastSyncedState = cloneState(stateToPersist);
        this.notifyOtherTabs({
          tabId: this.tabId,
          updatedAt: savedAt,
          revision: nextRevision,
          idbRevision: idbRes.ok ? nextRevision : (prevSync?.idbRevision ?? 0),
          lsRevision: lsRes.ok ? nextRevision : (prevSync?.lsRevision ?? 0),
        });
      }

      const mergePayload = mergedConflict
        ? { mergedConflict: true as const, mergedState: stateToPersist }
        : {};

      if (idbRes.ok && lsRes.ok) {
        return {
          ok: true,
          indexedDbOk: true,
          localStorageOk: true,
          quotaExceeded: false,
          ...mergePayload,
        };
      }

      if (idbRes.ok && !lsRes.ok) {
        return {
          ok: true,
          indexedDbOk: true,
          localStorageOk: false,
          quotaExceeded: lsRes.quotaExceeded,
          ...mergePayload,
          warning: lsRes.quotaExceeded
            ? 'Saved to IndexedDB, but localStorage fallback reached browser quota. Consider exporting a JSON backup.'
            : `Saved to IndexedDB, but localStorage mirror failed (${lsRes.error}).`,
        };
      }

      if (!idbRes.ok && lsRes.ok) {
        const idbUnavailable = typeof indexedDB === 'undefined';
        return {
          ok: true,
          indexedDbOk: false,
          localStorageOk: true,
          quotaExceeded: idbRes.quotaExceeded,
          ...mergePayload,
          ...(idbUnavailable
            ? {}
            : {
                warning: `IndexedDB write failed (${idbRes.error}); saved to localStorage fallback.`,
              }),
        };
      }

      return {
        ok: false,
        indexedDbOk: false,
        localStorageOk: false,
        quotaExceeded,
        error: quotaExceeded
          ? 'Browser storage quota exceeded in both IndexedDB and localStorage. Export a JSON backup now to avoid losing changes.'
          : `Failed to persist changes (${idbRes.error ?? lsRes.error ?? 'Storage blocked'}). Export a JSON backup to protect your data.`,
      };
    };

    const next = this.writeQueue.then(runSave, runSave);
    this.writeQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async save(state: BitynState): Promise<void> {
    await this.saveDetailed(state);
  }

  async clear(): Promise<void> {
    const runClear = async () => {
      clearLocalStorage();
      try {
        const db = await openDatabase();
        try {
          await new Promise<void>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readwrite');
            const store = tx.objectStore(STORE_NAME);
            store.delete(STATE_KEY);
            store.delete(META_KEY);
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
          });
        } finally {
          db.close();
        }
      } catch {
        // Ignore if IndexedDB is unavailable
      }
      const prevSync = readSyncMetaFromLocalStorage();
      this.lastKnownRevision =
        Math.max(
          this.lastKnownRevision,
          prevSync?.revision ?? 0,
          prevSync?.idbRevision ?? 0,
          prevSync?.lsRevision ?? 0,
        ) + 1;
      this.lastSyncedState = null;
      this.notifyOtherTabs({
        tabId: this.tabId,
        updatedAt: new Date().toISOString(),
        revision: this.lastKnownRevision,
        idbRevision: 0,
        lsRevision: 0,
      });
    };

    const next = this.writeQueue.then(runClear, runClear);
    this.writeQueue = next.then(
      () => undefined,
      () => undefined,
    );
    await next;
  }

  subscribeExternalChange(listener: (event: StorageSyncEvent) => void): () => void {
    const cleanups: Array<() => void> = [];
    let lastHandledKey = '';

    const emitIfExternal = (event: unknown) => {
      if (!event || typeof event !== 'object') return;
      const e = event as Partial<StorageSyncEvent>;
      if (typeof e.tabId !== 'string' || e.tabId === this.tabId) return;
      if (typeof e.updatedAt !== 'string') return;
      const dedupeKey = `${e.tabId}::${e.revision ?? 0}::${e.updatedAt}`;
      if (dedupeKey === lastHandledKey) return;
      lastHandledKey = dedupeKey;
      listener({
        tabId: e.tabId,
        updatedAt: e.updatedAt,
        revision: typeof e.revision === 'number' ? e.revision : 0,
      });
    };

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        const onMessage = (msg: MessageEvent) => emitIfExternal(msg.data);
        ch.addEventListener('message', onMessage);
        cleanups.push(() => {
          ch.removeEventListener('message', onMessage);
          ch.close();
        });
      } catch {
        // Fallback to window storage event only
      }
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onStorage = (e: StorageEvent) => {
        if (e.key !== LS_SYNC_KEY || !e.newValue) return;
        try {
          emitIfExternal(JSON.parse(e.newValue));
        } catch {
          // Ignore malformed sync payload
        }
      };
      window.addEventListener('storage', onStorage);
      cleanups.push(() => window.removeEventListener('storage', onStorage));
    }

    return () => {
      for (const fn of cleanups) fn();
    };
  }
}

export const defaultStorage: StorageAdapter = new IndexedDbStorageAdapter();
