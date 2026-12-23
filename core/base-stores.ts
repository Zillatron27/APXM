import type { PrunApi } from '../types/prun-api';
import { getStorageByAddressableId } from '../stores/entities/storage';
import { useSitesStore } from '../stores/entities/sites';
import { useWarehouseStore } from '../stores/warehouses';
import { extractPlanetNaturalId } from '../lib/address';

/**
 * The player's warehouse on the base's planet, if there is one. A warehouse
 * belongs to the planet, not the base: its store is keyed on the warehouse id,
 * so it is found by location rather than by site id.
 */
export function getBaseWarehouseStore(siteId: string): PrunApi.Store | undefined {
  const site = useSitesStore.getState().getById(siteId);
  const planet = site && extractPlanetNaturalId(site.address);
  const warehouse = planet ? useWarehouseStore.getState().getByPlanet(planet) : undefined;
  return (
    warehouse &&
    getStorageByAddressableId(warehouse.warehouseId).find((s) => s.type === 'WAREHOUSE_STORE')
  );
}
