import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultState } from '../domain/constants';
import {
  IndexedDbStorageAdapter,
  LS_FALLBACK_KEY,
  LS_SYNC_KEY,
} from '../storage/indexedDbStorage';
import { inspectAndValidateBackup, serializeBackupJson } from '../utils/backup';
import type { StorageSyncEvent } from '../storage/storageAdapter';

function createMockLocalStorage(options?: {
  throwQuotaOnSet?: boolean;
  throwGenericOnSet?: boolean;
}) {
  const store = new Map<string, string>();
  return {
    store,
    api: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (options?.throwQuotaOnSet && k === LS_FALLBACK_KEY) {
          const err = new Error('QuotaExceededError');
          err.name = 'QuotaExceededError';
          throw err;
        }
        if (options?.throwGenericOnSet && k === LS_FALLBACK_KEY) {
          throw new Error('SecurityError: storage blocked');
        }
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => store.clear(),
    },
  };
}

function createMockIndexedDb(options?: {
  storedValue?: unknown;
  failOpen?: boolean;
  failWrite?: boolean;
  failWriteQuota?: boolean;
}) {
  const savedMap = new Map<string, unknown>();
  if (options?.storedValue !== undefined) {
    savedMap.set('primary', options.storedValue);
  }
  const mockIdb = {
    open: () => {
      const req: Record<string, unknown> = {};
      queueMicrotask(() => {
        if (options?.failOpen) {
          req.error = new Error('IDB open blocked');
          (req.onerror as (() => void) | undefined)?.();
          return;
        }
        const db = {
          objectStoreNames: { contains: () => true },
          createObjectStore: () => ({}),
          close: () => {},
          transaction: (_name: string, mode: string) => {
            const tx: Record<string, unknown> = {};
            let pendingWrites = 0;
            let txFailed = false;
            const scheduleComplete = () => {
              pendingWrites += 1;
              queueMicrotask(() => {
                pendingWrites -= 1;
                if (pendingWrites === 0 && !txFailed) {
                  (tx.oncomplete as (() => void) | undefined)?.();
                }
              });
            };
            const store = {
              get: (key: string) => {
                const getReq: Record<string, unknown> = {};
                queueMicrotask(() => {
                  getReq.result = savedMap.get(key);
                  (getReq.onsuccess as (() => void) | undefined)?.();
                });
                return getReq;
              },
              put: (val: unknown, key: string) => {
                if (options?.failWriteQuota) {
                  if (!txFailed) {
                    txFailed = true;
                    queueMicrotask(() => {
                      const err = new Error('IndexedDB quota exceeded');
                      err.name = 'QuotaExceededError';
                      tx.error = err;
                      (tx.onerror as (() => void) | undefined)?.();
                    });
                  }
                  return;
                }
                if (options?.failWrite) {
                  if (!txFailed) {
                    txFailed = true;
                    queueMicrotask(() => {
                      tx.error = new Error('Disk I/O write error');
                      (tx.onerror as (() => void) | undefined)?.();
                    });
                  }
                  return;
                }
                savedMap.set(key, val);
                scheduleComplete();
              },
              delete: (key: string) => {
                savedMap.delete(key);
                scheduleComplete();
              },
            };
            if (mode === 'readonly' || mode === 'readwrite') {
              tx.objectStore = () => store;
            }
            return tx;
          },
        };
        req.result = db;
        (req.onsuccess as (() => void) | undefined)?.();
      });
      return req;
    },
  };

  return {
    mockIdb,
    getSavedValue: () => savedMap.get('primary'),
  };
}

describe('C1: data persistence, corruption recovery, write errors & multi-tab sync', () => {
  const originalIndexedDb = globalThis.indexedDB;
  const originalBroadcastChannel = globalThis.BroadcastChannel;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: originalIndexedDb,
      configurable: true,
    });
    Object.defineProperty(globalThis, 'BroadcastChannel', {
      value: originalBroadcastChannel,
      configurable: true,
    });
  });

  it('detects corrupted JSON in localStorage without returning empty or losing raw data', async () => {
    const ls = createMockLocalStorage();
    const corruptRaw = '{"version":1,"habits":[{"id":"h1","name":"Broken"';
    ls.store.set(LS_FALLBACK_KEY, corruptRaw);

    Object.defineProperty(globalThis, 'localStorage', { value: ls.api, configurable: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: undefined, configurable: true });

    const adapter = new IndexedDbStorageAdapter('tab-corrupt-1');
    const result = await adapter.loadDetailed();

    expect(result.status).toBe('corrupted');
    if (result.status === 'corrupted') {
      expect(result.source).toBe('localstorage');
      expect(result.rawData).toBe(corruptRaw);
      expect(result.error.toLowerCase()).toContain('invalid json');
    }
    // Raw stored entry must remain untouched
    expect(ls.store.get(LS_FALLBACK_KEY)).toBe(corruptRaw);
  });

  it('flags future/incompatible schema versions as corrupted instead of silently wiping state', async () => {
    const ls = createMockLocalStorage();
    const futurePayload = JSON.stringify({ version: 99, habits: [], completions: [] });
    ls.store.set(LS_FALLBACK_KEY, futurePayload);

    Object.defineProperty(globalThis, 'localStorage', { value: ls.api, configurable: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: undefined, configurable: true });

    const adapter = new IndexedDbStorageAdapter('tab-future-1');
    const result = await adapter.loadDetailed();

    expect(result.status).toBe('corrupted');
    if (result.status === 'corrupted') {
      expect(result.rawData).toBe(futurePayload);
      expect(result.error).toContain('v99');
    }
  });

  it('recovers cleanly from valid localStorage mirror if IndexedDB record is corrupted', async () => {
    const validState = createDefaultState('2026-12-01T10:00:00.000Z');
    validState.profile.username = 'safe_user';
    const ls = createMockLocalStorage();
    ls.store.set(LS_FALLBACK_KEY, JSON.stringify(validState));

    const { mockIdb } = createMockIndexedDb({
      storedValue: { invalid: true, habits: 'not-an-array' },
    });

    Object.defineProperty(globalThis, 'localStorage', { value: ls.api, configurable: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: mockIdb, configurable: true });

    const adapter = new IndexedDbStorageAdapter('tab-recover-1');
    const result = await adapter.loadDetailed();

    expect(result.status).toBe('ok');
    if (result.status === 'ok') {
      expect(result.source).toBe('localstorage');
      expect(result.state.profile.username).toBe('safe_user');
      expect(result.warning).toBeTruthy();
    }
  });

  it('reports localStorage QuotaExceededError explicitly instead of swallowing it silently', async () => {
    const ls = createMockLocalStorage({ throwQuotaOnSet: true });
    const { mockIdb, getSavedValue } = createMockIndexedDb();

    Object.defineProperty(globalThis, 'localStorage', { value: ls.api, configurable: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: mockIdb, configurable: true });

    const adapter = new IndexedDbStorageAdapter('tab-quota-ls');
    const state = createDefaultState('2026-12-10T08:00:00.000Z');
    const res = await adapter.saveDetailed(state);

    expect(res.ok).toBe(true);
    expect(res.indexedDbOk).toBe(true);
    expect(res.localStorageOk).toBe(false);
    expect(res.quotaExceeded).toBe(true);
    expect(res.warning).toContain('quota');
    expect(getSavedValue()).toEqual(state);
  });

  it('reports IndexedDB write failure explicitly while preserving localStorage fallback', async () => {
    const ls = createMockLocalStorage();
    const { mockIdb } = createMockIndexedDb({ failWrite: true });

    Object.defineProperty(globalThis, 'localStorage', { value: ls.api, configurable: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: mockIdb, configurable: true });

    const adapter = new IndexedDbStorageAdapter('tab-idb-fail');
    const state = createDefaultState('2026-12-10T08:00:00.000Z');
    const res = await adapter.saveDetailed(state);

    expect(res.ok).toBe(true);
    expect(res.indexedDbOk).toBe(false);
    expect(res.localStorageOk).toBe(true);
    expect(res.warning).toContain('IndexedDB write failed');
  });

  it('returns ok: false with clear error when BOTH IndexedDB and localStorage fail to write', async () => {
    const ls = createMockLocalStorage({ throwQuotaOnSet: true });
    const { mockIdb } = createMockIndexedDb({ failWriteQuota: true });

    Object.defineProperty(globalThis, 'localStorage', { value: ls.api, configurable: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: mockIdb, configurable: true });

    const adapter = new IndexedDbStorageAdapter('tab-both-fail');
    const state = createDefaultState('2026-12-10T08:00:00.000Z');
    const res = await adapter.saveDetailed(state);

    expect(res.ok).toBe(false);
    expect(res.indexedDbOk).toBe(false);
    expect(res.localStorageOk).toBe(false);
    expect(res.quotaExceeded).toBe(true);
    expect(res.error).toContain('quota exceeded');
  });

  it('broadcasts multi-tab updates to other tabs without echoing back to the originating tab', async () => {
    const ls = createMockLocalStorage();
    const { mockIdb } = createMockIndexedDb();

    // In-memory BroadcastChannel hub simulating multiple open tabs
    const channels = new Set<{
      listeners: Set<(ev: MessageEvent) => void>;
    }>();

    class MockBroadcastChannel {
      listeners = new Set<(ev: MessageEvent) => void>();
      constructor() {
        channels.add(this);
      }
      addEventListener(_type: string, fn: (ev: MessageEvent) => void) {
        this.listeners.add(fn);
      }
      removeEventListener(_type: string, fn: (ev: MessageEvent) => void) {
        this.listeners.delete(fn);
      }
      postMessage(data: unknown) {
        for (const ch of channels) {
          if (ch === this) continue;
          for (const fn of ch.listeners) {
            fn({ data } as MessageEvent);
          }
        }
      }
      close() {
        channels.delete(this);
      }
    }

    Object.defineProperty(globalThis, 'localStorage', { value: ls.api, configurable: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: mockIdb, configurable: true });
    Object.defineProperty(globalThis, 'BroadcastChannel', {
      value: MockBroadcastChannel,
      configurable: true,
    });

    const tabA = new IndexedDbStorageAdapter('tab-A');
    const tabB = new IndexedDbStorageAdapter('tab-B');

    const eventsA: StorageSyncEvent[] = [];
    const eventsB: StorageSyncEvent[] = [];

    const unsubA = tabA.subscribeExternalChange((ev) => eventsA.push(ev));
    const unsubB = tabB.subscribeExternalChange((ev) => eventsB.push(ev));

    const state = createDefaultState('2026-12-10T08:00:00.000Z');
    state.profile.username = 'synced_dev';
    await tabA.saveDetailed(state);

    expect(eventsA).toHaveLength(0); // Never echoes to originating tab
    expect(eventsB).toHaveLength(1); // Other tab receives sync signal
    expect(eventsB[0].tabId).toBe('tab-A');
    expect(ls.store.get(LS_SYNC_KEY)).toContain('tab-A');

    // Tab B reloads and gets Tab A's latest state
    const reloadedByB = await tabB.loadDetailed();
    expect(reloadedByB.status).toBe('ok');
    if (reloadedByB.status === 'ok') {
      expect(reloadedByB.state.profile.username).toBe('synced_dev');
    }

    unsubA();
    unsubB();
  });

  it('maintains backward compatibility with legacy v1 raw backups and versioned envelopes', async () => {
    const legacyRawV1 = JSON.stringify({
      version: 1,
      profile: {
        username: 'legacy_builder',
        displayName: 'Legacy Builder',
        bio: 'Old schema without privacy or avatarColor',
        joinedAt: '2025-01-10T00:00:00.000Z',
      },
      preferences: {
        theme: 'dimmed', // Legacy theme mode must normalize to 'dark'
        graphPalette: 'github',
        weekStartsOn: 1,
        compactMode: false,
      },
      habits: [
        {
          id: 'hab_legacy',
          name: 'Morning Run',
          description: '',
          color: '#39D353',
          schedule: { type: 'weekly', weeklyTarget: 3 },
          createdAt: '2025-01-10T08:00:00.000Z',
          updatedAt: '2025-01-10T08:00:00.000Z',
        },
      ],
      completions: [
        {
          id: 'hab_legacy_2026-12-10',
          habitId: 'hab_legacy',
          date: '2026-12-10',
          completedAt: '2026-12-10T09:00:00.000Z',
        },
      ],
      unlockedAchievements: {
        'first-commit': { id: 'first-commit', unlockedAt: '2025-01-10T09:00:00.000Z' },
      },
    });

    const ls = createMockLocalStorage();
    ls.store.set(LS_FALLBACK_KEY, legacyRawV1);
    Object.defineProperty(globalThis, 'localStorage', { value: ls.api, configurable: true });
    Object.defineProperty(globalThis, 'indexedDB', { value: undefined, configurable: true });

    const adapter = new IndexedDbStorageAdapter('tab-legacy');
    const loaded = await adapter.loadDetailed();
    expect(loaded.status).toBe('ok');
    if (loaded.status === 'ok') {
      expect(loaded.state.preferences.theme).toBe('dark');
      expect(loaded.state.habits).toHaveLength(1);
      expect(loaded.state.completions).toHaveLength(1);

      // Re-exporting as versioned envelope round-trips cleanly
      const envelopeJson = serializeBackupJson(loaded.state);
      const inspected = inspectAndValidateBackup(envelopeJson, '2026-12-19');
      expect(inspected.ok).toBe(true);
      if (inspected.ok) {
        expect(inspected.summary.schemaVersion).toBe(1);
        expect(inspected.state.profile.username).toBe('legacy_builder');
      }
    }
  });
});
