import { useMemo } from 'react';
import { getBaseStorageFill, type BaseStorageFill } from '../../core/storage-fill';
import type { SiteBurnSummary } from '../../core/burn';
import { useStorageStore } from '../../stores/entities/storage';
import { useWarehouseStore } from '../../stores/warehouses';
import { useMaterialsStore } from '../../stores/reference';
import { useSiteSourceStore } from '../../stores/site-data-sources';
import { useTick } from '../../hooks/useTick';

/**
 * Storage fill for one base card. `summary` is already recomputed when burn,
 * ships, flights or the inbound toggle change, so only the rest is watched
 * here. The tick drops a ship from the inbound share once it has arrived.
 */
export function useBaseStorageFill(summary: SiteBurnSummary): BaseStorageFill {
  const storageUpdated = useStorageStore((s) => s.lastUpdated);
  const warehouses = useWarehouseStore((s) => s.warehouses);
  const materialsUpdated = useMaterialsStore((s) => s.lastUpdated);
  const sources = useSiteSourceStore((s) => s.entities.get(summary.siteId));
  const tick = useTick(60000);

  return useMemo(
    () => getBaseStorageFill(summary, Date.now()),
    [summary, storageUpdated, warehouses, materialsUpdated, sources, tick]
  );
}
