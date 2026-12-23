import { browser } from 'wxt/browser';
import { CACHE_TTL_MS, persistedStores } from './create-entity-store';
import { useProductionStore } from './entities/production';
import { useWorkforceStore } from './entities/workforce';
import { useSiteSourceStore, type SiteSourceEntry } from './site-data-sources';
import { warn } from '../lib/debug/logger';

/** When this page's script loaded. Any arrival time before it came from the cache. */
const SESSION_STARTED_AT = Date.now();

function isContextInvalidated(error: unknown): boolean {
  return String(error).includes('Extension context invalidated');
}

/**
 * Rehydrates all persisted entity stores from browser.storage.local.
 * Runs in parallel since stores are independent.
 */
export async function rehydrateAllStores(): Promise<void> {
  await Promise.all(persistedStores.map((s) => s.rehydrate()));
  settleCachedBurnData();
}

/**
 * Labels burn data from an earlier session as cached, and drops any base's
 * workforce or production older than the cache limit.
 *
 * The stores' own limit runs from the last save, and refreshing one base
 * saves them all, so on its own it would let a base that is never refreshed
 * stay cached indefinitely. Data with no recorded age is dropped too: it
 * cannot be shown honestly.
 */
export function settleCachedBurnData(
  now: number = Date.now(),
  sessionStartedAt: number = SESSION_STARTED_AT
): void {
  const settle = (entry: SiteSourceEntry | undefined): SiteSourceEntry | undefined => {
    if (!entry || now - entry.updatedAt > CACHE_TTL_MS) return undefined;
    return entry.updatedAt < sessionStartedAt ? { ...entry, source: 'cache' } : entry;
  };

  const sources = useSiteSourceStore.getState();
  sources.setAll(
    sources.getAll().map(({ siteId, workforce, production }) => ({
      siteId,
      workforce: settle(workforce),
      production: settle(production),
    }))
  );

  const workforce = useWorkforceStore.getState();
  workforce.setAll(workforce.getAll().filter((w) => sources.getById(w.siteId)?.workforce));

  const production = useProductionStore.getState();
  production.setAll(production.getAll().filter((l) => sources.getById(l.siteId)?.production));
}

/**
 * Clears all APXM cache entries from browser.storage.local.
 */
export async function clearAllCache(): Promise<void> {
  const keys = persistedStores.map((s) => s.key);
  if (keys.length === 0) return;

  try {
    await browser.storage.local.remove(keys);
  } catch (err) {
    if (!isContextInvalidated(err)) {
      warn('Failed to clear all cache keys:', err);
    }
  }
}
