import { createEntityStore, type DataSource } from './create-entity-store';

/**
 * When, and from where, each base's burn data last arrived.
 *
 * Burn is calculated from a base's workforce and production lines, and APEX
 * sends each of those separately, per base, only when a buffer for that base
 * is opened. Neither is in the login data, so the site list arriving says
 * nothing about how old they are. Only the full per-base messages count: a
 * change to a single production line does not confirm the rest.
 */
export type BurnPart = 'workforce' | 'production';

export interface SiteSourceEntry {
  source: DataSource;
  updatedAt: number;
}

export type SiteBurnSources = { siteId: string } & Partial<Record<BurnPart, SiteSourceEntry>>;

/** Saved next to the workforce and production caches, whose real age it holds. */
export const useSiteSourceStore = createEntityStore<SiteBurnSources>(
  'siteSources',
  (sources) => sources.siteId,
  { key: 'apxm_cache_site_sources' }
);

/** Records that a base's full workforce or production has just been written. */
export function markBurnPart(
  part: BurnPart,
  siteIds: Iterable<string>,
  source: DataSource,
  updatedAt: number = Date.now()
): void {
  const store = useSiteSourceStore.getState();
  store.setMany(
    Array.from(siteIds, (siteId) => ({
      ...store.getById(siteId),
      siteId,
      [part]: { source, updatedAt },
    }))
  );
  store.setFetched(source);
}

/**
 * The age and source of a base's burn figures: the older time and the weaker
 * source of its two parts. Undefined until both parts have arrived, because
 * burn worked out from only one of them is not burn data.
 */
export function deriveBurnEntry(sources: SiteBurnSources | undefined): SiteSourceEntry | undefined {
  if (!sources?.workforce || !sources.production) return undefined;
  const parts = new Map([
    ['workforce', sources.workforce],
    ['production', sources.production],
  ]);
  return {
    source: deriveWeakestSource(parts),
    updatedAt: Math.min(sources.workforce.updatedAt, sources.production.updatedAt),
  };
}

/**
 * True once both parts have arrived live since the page loaded (or since the
 * last reconnect, which clears the store).
 */
export function isBurnDataLive(siteId: string): boolean {
  return deriveBurnEntry(useSiteSourceStore.getState().getById(siteId))?.source === 'websocket';
}

/** Burn entries for every base whose burn data has arrived. */
export function deriveBurnEntries(
  allSources: Map<string, SiteBurnSources>
): Map<string, SiteSourceEntry> {
  const entries = new Map<string, SiteSourceEntry>();
  for (const [siteId, sources] of allSources) {
    const entry = deriveBurnEntry(sources);
    if (entry) entries.set(siteId, entry);
  }
  return entries;
}

/**
 * Weakest-link data source across all entries: cache < fio < websocket.
 * If any entry is showing cached data, the whole summary is "cache".
 */
export function deriveWeakestSource(entries: Map<string, SiteSourceEntry>): DataSource {
  if (entries.size === 0) return null;
  let hasCache = false;
  let hasFio = false;
  for (const entry of entries.values()) {
    if (entry.source === 'cache') hasCache = true;
    else if (entry.source === 'fio') hasFio = true;
  }
  if (hasCache) return 'cache';
  if (hasFio) return 'fio';
  return 'websocket';
}

/**
 * Oldest update timestamp across all sites — the most pessimistic age to
 * surface in a staleness badge. Returns null when there are no entries.
 */
export function deriveOldestUpdate(entries: Map<string, SiteSourceEntry>): number | null {
  if (entries.size === 0) return null;
  let oldest = Infinity;
  for (const entry of entries.values()) {
    if (entry.updatedAt < oldest) oldest = entry.updatedAt;
  }
  return oldest === Infinity ? null : oldest;
}
