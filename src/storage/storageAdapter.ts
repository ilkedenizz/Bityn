import type { BitynState } from '../domain/types';

export interface StorageAdapter {
  load(): Promise<BitynState | null>;
  save(state: BitynState): Promise<void>;
  clear(): Promise<void>;
}
