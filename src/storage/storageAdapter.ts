import type { BitynState } from '../domain/types';

export type StorageSource = 'indexeddb' | 'localstorage';

export type StorageLoadResult =
  | { status: 'empty' }
  | {
      status: 'ok';
      state: BitynState;
      source: StorageSource;
      warning?: string;
    }
  | {
      status: 'corrupted';
      source: StorageSource;
      error: string;
      rawData: string;
      /** Present when primary IndexedDB is corrupted and localStorage holds an older/stale snapshot */
      fallbackState?: BitynState;
      fallbackSavedAt?: string | null;
    };

export interface StorageSaveOptions {
  /** Set true for explicit Replace backup / Recovery / Reset actions that must overwrite storage intentionally */
  skipConflictMerge?: boolean;
}

export interface StorageSaveResult {
  ok: boolean;
  indexedDbOk: boolean;
  localStorageOk: boolean;
  quotaExceeded: boolean;
  mergedConflict?: boolean;
  mergedState?: BitynState;
  error?: string;
  warning?: string;
}

export interface StorageSyncEvent {
  tabId: string;
  updatedAt: string;
  revision: number;
}

export interface StorageAdapter {
  load(): Promise<BitynState | null>;
  save(state: BitynState): Promise<void>;
  clear(): Promise<void>;
  loadDetailed?(): Promise<StorageLoadResult>;
  saveDetailed?(
    state: BitynState,
    options?: StorageSaveOptions,
  ): Promise<StorageSaveResult>;
  subscribeExternalChange?(listener: (event: StorageSyncEvent) => void): () => void;
}
