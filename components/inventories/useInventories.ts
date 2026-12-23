import { useMemo } from 'react';
import { listInventories, type InventoryRow } from '../../core/inventories';
import { useSiteBurns } from '../burn';
import { useShipsStore } from '../../stores/entities/ships';
import { useStorageStore } from '../../stores/entities/storage';
import { useWarehouseStore } from '../../stores/warehouses';
import { useMaterialsStore } from '../../stores/reference';
import { useSiteSourceStore } from '../../stores/site-data-sources';
import { useTick } from '../../hooks/useTick';

/** All inventories, kept current. Burn summaries already follow sites and flights. */
export function useInventories(): InventoryRow[] {
  const burnSummaries = useSiteBurns();
  const storageUpdated = useStorageStore((s) => s.lastUpdated);
  const shipsUpdated = useShipsStore((s) => s.lastUpdated);
  const warehouses = useWarehouseStore((s) => s.warehouses);
  const materialsUpdated = useMaterialsStore((s) => s.lastUpdated);
  const siteSources = useSiteSourceStore((s) => s.entities);
  const tick = useTick(60000);

  return useMemo(
    () => listInventories(burnSummaries, Date.now()),
    [burnSummaries, storageUpdated, shipsUpdated, warehouses, materialsUpdated, siteSources, tick]
  );
}
