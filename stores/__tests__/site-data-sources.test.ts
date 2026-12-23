import { describe, it, expect, beforeEach } from 'vitest';
import {
  useSiteSourceStore,
  markBurnPart,
  deriveBurnEntry,
  deriveBurnEntries,
  deriveWeakestSource,
  deriveOldestUpdate,
  type SiteSourceEntry,
} from '../site-data-sources';

describe('markBurnPart', () => {
  beforeEach(() => {
    useSiteSourceStore.getState().clear();
  });

  it('records one part without touching the other', () => {
    markBurnPart('workforce', ['site-1'], 'cache', 1000);
    markBurnPart('production', ['site-1'], 'websocket', 2000);

    expect(useSiteSourceStore.getState().getById('site-1')).toEqual({
      siteId: 'site-1',
      workforce: { source: 'cache', updatedAt: 1000 },
      production: { source: 'websocket', updatedAt: 2000 },
    });
  });

  it('records every listed site and leaves the rest alone', () => {
    markBurnPart('workforce', ['site-0'], 'cache', 1000);
    markBurnPart('workforce', ['site-1', 'site-2'], 'fio', 3000);

    const { entities } = useSiteSourceStore.getState();
    expect(entities.size).toBe(3);
    expect(entities.get('site-0')?.workforce).toEqual({ source: 'cache', updatedAt: 1000 });
    expect(entities.get('site-2')?.workforce).toEqual({ source: 'fio', updatedAt: 3000 });
  });

  it('keeps both parts when they arrive in the same message batch', () => {
    useSiteSourceStore.beginBatch();
    markBurnPart('workforce', ['site-1'], 'websocket', 1000);
    markBurnPart('production', ['site-1'], 'websocket', 1001);
    useSiteSourceStore.endBatch();

    const sources = useSiteSourceStore.getState().entities.get('site-1');
    expect(sources?.workforce).toBeDefined();
    expect(sources?.production).toBeDefined();
  });
});

describe('deriveBurnEntry', () => {
  it('is undefined until both parts have arrived', () => {
    expect(deriveBurnEntry(undefined)).toBeUndefined();
    expect(
      deriveBurnEntry({ siteId: 's', workforce: { source: 'websocket', updatedAt: 1 } })
    ).toBeUndefined();
  });

  it('takes the older time and the weaker source', () => {
    expect(
      deriveBurnEntry({
        siteId: 's',
        workforce: { source: 'websocket', updatedAt: 5000 },
        production: { source: 'cache', updatedAt: 1000 },
      })
    ).toEqual({ source: 'cache', updatedAt: 1000 });
  });
});

describe('deriveBurnEntries', () => {
  it('leaves out bases with no complete burn data', () => {
    const part = { source: 'websocket' as const, updatedAt: 1000 };
    const entries = deriveBurnEntries(
      new Map([
        ['full', { siteId: 'full', workforce: part, production: part }],
        ['half', { siteId: 'half', workforce: part }],
      ])
    );
    expect([...entries.keys()]).toEqual(['full']);
  });
});

// Helper to build the Map shape the derive functions consume.
function entriesMap(
  ...list: Array<[string, SiteSourceEntry]>
): Map<string, SiteSourceEntry> {
  return new Map(list);
}

describe('deriveWeakestSource', () => {
  it('returns null for an empty map', () => {
    expect(deriveWeakestSource(entriesMap())).toBeNull();
  });

  it('all-websocket yields websocket', () => {
    const entries = entriesMap(
      ['site-1', { source: 'websocket', updatedAt: 1000 }],
      ['site-2', { source: 'websocket', updatedAt: 2000 }]
    );
    expect(deriveWeakestSource(entries)).toBe('websocket');
  });

  it('fio beats websocket — mixed fio+websocket yields fio', () => {
    const entries = entriesMap(
      ['site-1', { source: 'websocket', updatedAt: 1000 }],
      ['site-2', { source: 'fio', updatedAt: 2000 }]
    );
    expect(deriveWeakestSource(entries)).toBe('fio');
  });

  it('cache beats everything — a mixed map yields cache', () => {
    const entries = entriesMap(
      ['site-1', { source: 'websocket', updatedAt: 1000 }],
      ['site-2', { source: 'fio', updatedAt: 2000 }],
      ['site-3', { source: 'cache', updatedAt: 3000 }]
    );
    expect(deriveWeakestSource(entries)).toBe('cache');
  });
});

describe('deriveOldestUpdate', () => {
  it('returns null for an empty map', () => {
    expect(deriveOldestUpdate(entriesMap())).toBeNull();
  });

  it('returns the oldest timestamp across all sites', () => {
    const entries = entriesMap(
      ['site-1', { source: 'websocket', updatedAt: 5000 }],
      ['site-2', { source: 'fio', updatedAt: 1000 }],
      ['site-3', { source: 'websocket', updatedAt: 3000 }]
    );
    expect(deriveOldestUpdate(entries)).toBe(1000);
  });
});
