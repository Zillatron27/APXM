import { describe, it, expect, beforeEach } from 'vitest';
import { settleCachedBurnData } from '../cache';
import { clearAllEntityStores, useProductionStore, useWorkforceStore } from '../entities';
import { deriveBurnEntry, markBurnPart, useSiteSourceStore } from '../site-data-sources';
import { createTestProductionLine, createTestWorkforce } from '../../__tests__/fixtures/factories';

const HOUR_MS = 60 * 60 * 1000;
const NOW = 1_000 * HOUR_MS;
const SESSION_START = NOW - 1000;

function storeBase(siteId: string, updatedAt: number | null): void {
  useWorkforceStore.getState().setOne(createTestWorkforce({ siteId }));
  useProductionStore.getState().setOne(createTestProductionLine({ id: `line-${siteId}`, siteId }));
  if (updatedAt === null) return;
  markBurnPart('workforce', [siteId], 'websocket', updatedAt);
  markBurnPart('production', [siteId], 'websocket', updatedAt);
}

describe('settleCachedBurnData', () => {
  beforeEach(() => {
    clearAllEntityStores();
  });

  it('labels data from an earlier session as cached, keeping its real age', () => {
    storeBase('s1', NOW - 20 * HOUR_MS);
    settleCachedBurnData(NOW, SESSION_START);

    expect(deriveBurnEntry(useSiteSourceStore.getState().getById('s1'))).toEqual({
      source: 'cache',
      updatedAt: NOW - 20 * HOUR_MS,
    });
    expect(useWorkforceStore.getState().getById('s1')).toBeDefined();
  });

  it('drops only the base past the 24h limit', () => {
    storeBase('old', NOW - 25 * HOUR_MS);
    storeBase('recent', NOW - HOUR_MS);
    settleCachedBurnData(NOW, SESSION_START);

    expect([...useWorkforceStore.getState().entities.keys()]).toEqual(['recent']);
    expect([...useProductionStore.getState().entities.keys()]).toEqual(['line-recent']);
    expect(deriveBurnEntry(useSiteSourceStore.getState().getById('old'))).toBeUndefined();
  });

  it('drops burn data with no recorded age', () => {
    storeBase('s1', null);
    settleCachedBurnData(NOW, SESSION_START);

    expect(useWorkforceStore.getState().entities.size).toBe(0);
    expect(useProductionStore.getState().entities.size).toBe(0);
  });

  it('leaves data that arrived this session live', () => {
    storeBase('s1', NOW);
    settleCachedBurnData(NOW, SESSION_START);

    expect(deriveBurnEntry(useSiteSourceStore.getState().getById('s1'))?.source).toBe('websocket');
  });
});
