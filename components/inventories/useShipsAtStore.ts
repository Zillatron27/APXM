import { getStoreAddress, isSameAddress } from '../../lib/act/actions/utils';
import { getFlightByShipId } from '../../stores/entities/flights';
import { useShipsStore } from '../../stores/entities/ships';
import { useStorageStore } from '../../stores/entities/storage';
import type { FleetFilter } from '../../stores/gameState';
import { useFleetDetails, type ShipDetail } from '../views/hooks';

// Module-level so useFleetDetails' memo, keyed on this Set, holds.
const ALL_SHIPS: ReadonlySet<FleetFilter> = new Set<FleetFilter>(['all']);

export interface ShipsAtStore {
  docked: ShipDetail[];
  /** Soonest arrival first. */
  inbound: ShipDetail[];
}

/** The player's ships at the place a store is in, or flying to it. */
export function useShipsAtStore(storeId: string): ShipsAtStore {
  return useFindShipsAtStore()(storeId);
}

/** The same lookup for a list of stores, assembling the fleet only once. */
export function useFindShipsAtStore(): (storeId: string) => ShipsAtStore {
  const { ships } = useFleetDetails(ALL_SHIPS);
  const stores = useStorageStore((s) => s.entities);

  return (storeId) => {
    const store = stores.get(storeId);
    const place = store && getStoreAddress(store);
    const here = ships.filter(({ id }) => {
      const shipPlace =
        getFlightByShipId(id)?.destination ?? useShipsStore.getState().getById(id)?.address;
      return isSameAddress(shipPlace ?? undefined, place);
    });
    return {
      docked: here.filter((ship) => ship.stationary),
      inbound: here
        .filter((ship) => !ship.stationary)
        .sort((a, b) => (a.etaMs ?? Infinity) - (b.etaMs ?? Infinity)),
    };
  };
}
