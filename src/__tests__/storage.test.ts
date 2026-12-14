import { describe, expect, it, beforeEach } from 'vitest';
import { createDefaultState } from '../domain/constants';
import { IndexedDbStorageAdapter } from '../storage/indexedDbStorage';

describe('IndexedDbStorageAdapter persistence', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
        clear: () => store.clear(),
      },
      configurable: true,
    });
  });

  it('persists, reloads, and clears BITYN state reliably', async () => {
    const adapter = new IndexedDbStorageAdapter();
    const state = createDefaultState('2026-12-14T10:00:00.000Z');
    state.profile.username = 'kieran_dev';
    state.habits.push({
      id: 'hab_1',
      name: 'Deep Work',
      description: '90 minutes focused engineering',
      color: '#39D353',
      schedule: { type: 'daily' },
      createdAt: '2026-12-14T10:00:00.000Z',
      updatedAt: '2026-12-14T10:00:00.000Z',
    });

    await adapter.save(state);
    const loaded = await adapter.load();

    expect(loaded).not.toBeNull();
    expect(loaded?.profile.username).toBe('kieran_dev');
    expect(loaded?.habits).toHaveLength(1);
    expect(loaded?.habits[0].name).toBe('Deep Work');

    await adapter.clear();
    const afterClear = await adapter.load();
    expect(afterClear).toBeNull();
  });
});
