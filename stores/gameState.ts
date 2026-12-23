import { create } from 'zustand';
import type { Urgency } from '../core/burn';
import type { InventoryType } from '../core/inventories';

/**
 * UI-related game state.
 * Connection state has been moved to stores/connection.ts.
 * Entity data is in stores/entities/*.ts.
 */

export type TabId = 'status' | 'fleet' | 'bases' | 'inventories' | 'contracts';

/**
 * Burn view filter tiers. 'surplus' is deliberately excluded: a site's
 * mostUrgent can never be surplus because workforce consumables always
 * burn on every base, so an INF tier matches nothing (tried and removed
 * 2026-06-10, see #24). Surplus exists per-material, not per-site.
 */
export type BurnFilter = Exclude<Urgency, 'surplus'> | 'all';
export type FleetFilter = 'idle' | 'in-transit' | 'all';
export type ContractFilter = 'pending' | 'closed' | 'fulfilled' | 'all';
export type InventoryFilter = InventoryType | 'all';

/**
 * A drill-down detail screen presented over the current tab as a slide-up
 * sheet. Session-scoped (not persisted) — a sheet that reopened on reload
 * would be a surprise. The entity name travels in the payload so the sheet
 * needs no store lookup for its title. This is the shared primitive for all
 * drill-downs: base status tiles (BURN / REPAIR / PROD) and fleet ship rows
 * each open their detail through it. New drill-downs add a union variant, not
 * a new navigation mechanism.
 */
export type SiteDetailType = 'production' | 'burn' | 'repair';
export type DetailView =
  | { type: SiteDetailType; siteId: string; siteName: string }
  | { type: 'ship'; shipId: string; shipName: string }
  | { type: 'inventory'; storeId: string; storeName: string; storeType: InventoryType }
  | { type: 'contract'; contractId: string; contractName: string };

// Non-ALL filter values per view, used by the toggle collapse/revert rules

/**
 * Shared filter-toggle rules for all view filter bars:
 * selecting ALL resets; deselecting the last filter reverts to ALL.
 * Selecting every individual filter does NOT collapse to ALL — on a
 * two-filter bar (contracts, fleet) that collapse made the second tap
 * light up ALL instead of the tapped filter, reading as "my tap didn't
 * take" (#81, tester report). Both chips lit is the honest state.
 */
export function toggleFilterSelection<T extends string>(
  current: ReadonlySet<T | 'all'>,
  filter: T | 'all'
): ReadonlySet<T | 'all'> {
  if (filter === 'all') return new Set<T | 'all'>(['all']);

  const next = new Set(current);
  next.delete('all');

  if (next.has(filter)) {
    next.delete(filter);
  } else {
    next.add(filter);
  }

  if (next.size === 0) return new Set<T | 'all'>(['all']);

  return next;
}

interface GameState {
  apexVisible: boolean;
  activeTab: TabId;
  // Filter selections are session-scoped (not persisted): they survive tab
  // switches but reset on reload. A filter that stuck across days would
  // silently hide bases/ships/contracts.
  burnFilters: ReadonlySet<BurnFilter>;
  fleetFilters: ReadonlySet<FleetFilter>;
  contractFilters: ReadonlySet<ContractFilter>;
  inventoryFilters: ReadonlySet<InventoryFilter>;
  // The active drill-down sheet, or null when none is open. Session-scoped.
  detailView: DetailView | null;
  /** True while a driven APEX action waits for the user's CONFIRM tap in
   *  APEX's own dialog. AppShell hides the (opaque) shell and drops the
   *  shadow host's background so the dialog is visible and tappable; a slim
   *  ConfirmBar is the only APXM chrome. Set from the action-feedback
   *  onManualConfirm signal. Session-scoped. */
  actConfirmPending: boolean;
  /** Reactive mirror of the shared #container action lock
   *  (lib/act/action-lock.ts), which is a plain module variable React can't
   *  observe. Written only by acquire/release. Session-scoped. */
  actionInFlight: boolean;
  /** True while the full Notifications view (#94) replaces the active tab's
   *  content. A view, not a DetailSheet: the single detailView slot must stay
   *  free so an alert's tap-through can open its target sheet over the list.
   *  Session-scoped. */
  alertsViewOpen: boolean;
  /** Same, for Settings, opened from the header cog. */
  settingsViewOpen: boolean;
  setApexVisible: (visible: boolean) => void;
  setActiveTab: (tab: TabId) => void;
  setDetailView: (view: DetailView | null) => void;
  setActConfirmPending: (pending: boolean) => void;
  setActionInFlight: (inFlight: boolean) => void;
  setAlertsViewOpen: (open: boolean) => void;
  setSettingsViewOpen: (open: boolean) => void;
  toggleBurnFilter: (filter: BurnFilter) => void;
  toggleFleetFilter: (filter: FleetFilter) => void;
  toggleContractFilter: (filter: ContractFilter) => void;
  toggleInventoryFilter: (filter: InventoryFilter) => void;
}

export const useGameState = create<GameState>((set) => ({
  apexVisible: false,
  activeTab: 'status',
  burnFilters: new Set<BurnFilter>(['all']),
  fleetFilters: new Set<FleetFilter>(['all']),
  contractFilters: new Set<ContractFilter>(['all']),
  inventoryFilters: new Set<InventoryFilter>(['all']),
  detailView: null,
  actConfirmPending: false,
  actionInFlight: false,
  alertsViewOpen: false,
  settingsViewOpen: false,
  setApexVisible: (apexVisible) => set({ apexVisible }),
  // A tab tap is also the way out of Notifications and Settings: the tab bar
  // stays visible beneath them, so leaving one open would show a tab lit for
  // content that isn't on screen.
  setActiveTab: (activeTab) => set({ activeTab, alertsViewOpen: false, settingsViewOpen: false }),
  setDetailView: (detailView) => set({ detailView }),
  setActConfirmPending: (actConfirmPending) => set({ actConfirmPending }),
  setActionInFlight: (actionInFlight) => set({ actionInFlight }),
  // Only one header view shows at a time, so opening either closes the other.
  setAlertsViewOpen: (alertsViewOpen) => set({ alertsViewOpen, settingsViewOpen: false }),
  setSettingsViewOpen: (settingsViewOpen) => set({ settingsViewOpen, alertsViewOpen: false }),
  toggleBurnFilter: (filter) =>
    set((state) => ({
      burnFilters: toggleFilterSelection(state.burnFilters, filter),
    })),
  toggleFleetFilter: (filter) =>
    set((state) => ({
      fleetFilters: toggleFilterSelection(state.fleetFilters, filter),
    })),
  toggleContractFilter: (filter) =>
    set((state) => ({
      contractFilters: toggleFilterSelection(state.contractFilters, filter),
    })),
  toggleInventoryFilter: (filter) =>
    set((state) => ({
      inventoryFilters: toggleFilterSelection(state.inventoryFilters, filter),
    })),
}));
