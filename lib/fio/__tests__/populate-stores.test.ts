import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { PrunApi } from '../../../types/prun-api';
import type { FioConfig } from '../types';

vi.mock('../client', () => ({
  fetchSites: vi.fn(),
  fetchWorkforce: vi.fn(),
  fetchStorage: vi.fn(),
  fetchProduction: vi.fn(),
}));

import { fetchSites, fetchWorkforce, fetchStorage, fetchProduction } from '../client';
import { populateStoresFromFio } from '../populate-stores';
import { useSitesStore } from '../../../stores/entities/sites';
import { useStorageStore } from '../../../stores/entities/storage';
import { useWorkforceStore } from '../../../stores/entities/workforce';
import { useProductionStore } from '../../../stores/entities/production';
import { deriveBurnEntry, markBurnPart, useSiteSourceStore } from '../../../stores/site-data-sources';

const config: FioConfig = { apiKey: 'k', username: 'u' };
const failure = { ok: false as const, error: { type: 'network' as const, message: 'down' } };

const sourceOf = (siteId: string) =>
  deriveBurnEntry(useSiteSourceStore.getState().getById(siteId))?.source;

describe('populateStoresFromFio site source stamping', () => {
  beforeEach(() => {
    vi.mocked(fetchSites).mockReset();
    vi.mocked(fetchWorkforce).mockReset();
    vi.mocked(fetchStorage).mockReset();
    vi.mocked(fetchProduction).mockReset();
    useSitesStore.getState().clear();
    useStorageStore.getState().clear();
    useWorkforceStore.getState().clear();
    useProductionStore.getState().clear();
    useSiteSourceStore.getState().clear();
    useSitesStore.getState().setAll([{ siteId: 's1' }, { siteId: 's2' }] as PrunApi.Site[]);
    markBurnPart('workforce', ['s1', 's2'], 'cache');
    markBurnPart('production', ['s1', 's2'], 'cache');
  });

  it('does not relabel cached sites as FIO when every fetch failed', async () => {
    vi.mocked(fetchSites).mockResolvedValue(failure);
    vi.mocked(fetchWorkforce).mockResolvedValue(failure);
    vi.mocked(fetchStorage).mockResolvedValue(failure);
    vi.mocked(fetchProduction).mockResolvedValue(failure);

    await populateStoresFromFio(config);

    expect(sourceOf('s1')).toBe('cache');
    expect(sourceOf('s2')).toBe('cache');
  });

  it('does not relabel burn data when only storage loaded', async () => {
    vi.mocked(fetchSites).mockResolvedValue(failure);
    vi.mocked(fetchWorkforce).mockResolvedValue(failure);
    vi.mocked(fetchProduction).mockResolvedValue(failure);
    vi.mocked(fetchStorage).mockResolvedValue({ ok: true, data: [] } as never);

    await populateStoresFromFio(config);

    expect(sourceOf('s1')).toBe('cache');
  });

  it('labels every base FIO once production loads, even one with no lines', async () => {
    markBurnPart('workforce', ['s1', 's2'], 'fio');
    vi.mocked(fetchSites).mockResolvedValue(failure);
    vi.mocked(fetchWorkforce).mockResolvedValue(failure);
    vi.mocked(fetchStorage).mockResolvedValue(failure);
    vi.mocked(fetchProduction).mockResolvedValue({ ok: true, data: [] } as never);

    await populateStoresFromFio(config);

    expect(sourceOf('s1')).toBe('fio');
    expect(sourceOf('s2')).toBe('fio');
  });

  it('leaves burn data the websocket has already delivered', async () => {
    useWorkforceStore.getState().setFetched('websocket');
    useProductionStore.getState().setFetched('websocket');
    markBurnPart('workforce', ['s1'], 'websocket');
    markBurnPart('production', ['s1'], 'websocket');
    vi.mocked(fetchSites).mockResolvedValue(failure);
    vi.mocked(fetchStorage).mockResolvedValue(failure);

    await populateStoresFromFio(config);

    expect(sourceOf('s1')).toBe('websocket');
  });
});
