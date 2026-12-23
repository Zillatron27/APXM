/**
 * Core single-buffer open sequence.
 *
 * Programmatically opens a BS (base storage) buffer in APEX to trigger
 * the server to send fresh data through the existing WebSocket pipeline.
 * This is the same technique rprun uses for XIT BURN — established,
 * molp-approved community practice.
 *
 * The sequence manipulates APEX's DOM to navigate the Buffer stack UI:
 * click into the stack, add a new card with the BS command, then click
 * the card to trigger the server request. The container is hidden
 * off-screen during this process to avoid visual flash.
 */

import type { BufferRefreshOptions, BufferRefreshStep } from './types';
import { useRefreshState } from '../../stores/refreshState';
import { useSitesStore } from '../../stores/entities';
import { isBurnDataLive, useSiteSourceStore } from '../../stores/site-data-sources';
import {
  getContainer,
  isAtStacksTopLevel,
  navigateToStacksTopLevel,
  saveContainerStyles,
  applyRefreshHide,
  restoreContainerStyles,
  findBufferStackHeader,
  findBackNav,
  findAddNewCardButton,
  getCommandInput,
  findCreateButton,
  findCancelButton,
  setInputValue,
  waitForElement,
} from './dom-helpers';
import { acquireActionLock, releaseActionLock } from '../act/action-lock';
import { openCardList, deleteLastCardMatching, exitEditMode, findCardRows, findNewCardByCommand } from '../buffer-cards';

export class BufferRefreshError extends Error {
  constructor(
    public readonly step: BufferRefreshStep,
    message: string
  ) {
    super(`[BufferRefresh:${step}] ${message}`);
    this.name = 'BufferRefreshError';
  }
}

/** Resolves true once the base's workforce and production are both live, false on timeout. */
function waitForBurnData(siteId: string, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const finish = (arrived: boolean) => {
      clearTimeout(timer);
      unsubscribe();
      resolve(arrived);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    const unsubscribe = useSiteSourceStore.subscribe(() => {
      if (isBurnDataLive(siteId)) finish(true);
    });
    if (isBurnDataLive(siteId)) finish(true);
  });
}

/**
 * Resolve a siteId (UUID) to an APEX BS buffer command using the planet's naturalId.
 * Falls back to the raw siteId if the site or planet code can't be resolved.
 */
export function buildBufferCommand(siteId: string): string {
  const site = useSitesStore.getState().getById(siteId);
  if (site) {
    for (const line of site.address.lines) {
      if (line.type === 'PLANET' && line.entity) {
        return `BS ${line.entity.naturalId}`;
      }
    }
    for (const line of site.address.lines) {
      if (line.type === 'STATION' && line.entity) {
        return `BS ${line.entity.naturalId}`;
      }
    }
  }
  console.warn(`[APXM BufferRefresh] Could not resolve planet code for site ${siteId}`);
  return `BS ${siteId}`;
}

/**
 * Execute a single buffer refresh: open a BS buffer to populate stores.
 *
 * Takes the shared action lock — the refresh drives the same #container as
 * contract/ship actions. Returns false without touching the DOM or the
 * site's refresh status when another action holds the lock: busy is not a
 * failure, so the card keeps showing whatever it showed before.
 */
export async function executeBufferRefresh(options: BufferRefreshOptions): Promise<boolean> {
  if (!acquireActionLock()) {
    console.warn('[APXM BufferRefresh] another action is running; refresh skipped');
    return false;
  }
  try {
    return await runBufferRefresh(options);
  } finally {
    releaseActionLock();
  }
}

/**
 * The refresh sequence itself. Caller must hold the action lock.
 *
 * APEX asks the server for a base's workforce and production only the first
 * time its buffer is opened after a page load. Once both have arrived there is
 * nothing more to fetch, so a repeat refresh succeeds without touching APEX.
 *
 * Returns true on success, false on failure. Always restores container
 * styles in the finally block — no visual leak on error.
 */
export async function runBufferRefresh(options: BufferRefreshOptions): Promise<boolean> {
  const {
    siteId,
    command,
    stepTimeoutMs = 1500,
    apexLoadTimeoutMs = 10000,
    dataTimeoutMs = 10000,
  } = options;
  const store = useRefreshState.getState();

  if (isBurnDataLive(siteId)) {
    store.updateSiteStatus(siteId, 'success');
    return true;
  }

  store.updateSiteStatus(siteId, 'loading');

  const container = await waitForElement(getContainer, apexLoadTimeoutMs);
  if (!container) {
    console.error('[APXM BufferRefresh] #container not found');
    store.updateSiteStatus(siteId, 'error');
    return false;
  }

  // Save styles before any manipulation
  const saved = saveContainerStyles(container);
  // Set once the card exists — the finally sweep deletes it (#84: refresh
  // cards are server-synced litter just like the ACT navigator's).
  let cardCreated = false;

  try {
    // Step 1: Ensure we're at the stacks top level.
    // Wait for the Buffer stack header first — DOM may not be fully settled yet
    // (e.g., on first run after page load). Only navigate if header doesn't appear.
    if (!isAtStacksTopLevel()) {
      const header = await waitForElement(findBufferStackHeader, stepTimeoutMs);
      if (!header) {
        // Neither the header nor a way back means APEX is still loading.
        await waitForElement(() => findBufferStackHeader() ?? findBackNav(), apexLoadTimeoutMs);
        const reached = await navigateToStacksTopLevel(stepTimeoutMs);
        if (!reached) {
          throw new BufferRefreshError('precondition', 'Could not navigate back to stacks top level');
        }
      }
    }

    // Step 2-3: Hide container off-screen
    applyRefreshHide(container);

    // Step 4: Click the Buffer stack header to open it
    const stackHeader = findBufferStackHeader();
    if (!stackHeader) {
      throw new BufferRefreshError('click-stack', 'Buffer stack header disappeared');
    }
    stackHeader.click();

    // Step 5: Wait for "Add New Card" button to appear
    const addButton = await waitForElement(findAddNewCardButton, stepTimeoutMs);
    if (!addButton) {
      throw new BufferRefreshError('wait-add-button', 'Add New Card button did not appear');
    }

    // Step 6: Click "Add New Card"
    addButton.click();

    // Step 7: Wait for command input to appear
    const input = await waitForElement(getCommandInput, stepTimeoutMs);
    if (!input) {
      throw new BufferRefreshError('wait-input', 'Command input did not appear');
    }

    // Step 8: Set the command text
    setInputValue(input, command);

    // Step 9: Wait for CREATE button (APEX React renders it after input change)
    const createBtn = await waitForElement(findCreateButton, stepTimeoutMs);
    if (!createBtn) {
      throw new BufferRefreshError('click-create', 'CREATE button not found');
    }
    // Only a row added by our CREATE counts: a user's existing card for the
    // same command must never be opened and then deleted at cleanup.
    const rowsBeforeCreate = findCardRows().length;
    createBtn.click();

    // Step 10: Wait for the new card to appear
    const card = await waitForElement(
      () => findNewCardByCommand(command, rowsBeforeCreate),
      stepTimeoutMs
    );
    if (!card) {
      throw new BufferRefreshError('wait-card', `Card for "${command}" did not appear`);
    }
    cardCreated = true;

    // Step 11: Click the card to trigger the server data request
    card.click();

    // Step 12: Done when the data itself has arrived, not after a fixed time
    if (!(await waitForBurnData(siteId, dataTimeoutMs))) {
      throw new BufferRefreshError('wait-data', `No complete burn data arrived for "${command}"`);
    }

    store.updateSiteStatus(siteId, 'success');
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[APXM BufferRefresh]', msg);
    store.updateSiteStatus(siteId, 'error');
    return false;
  } finally {
    // Dismiss any open add-card dialog left behind on error
    const cancelBtn = findCancelButton();
    if (cancelBtn) cancelBtn.click();

    // Navigate back to stacks top level so next run starts clean.
    // Iterative — handles multi-level depth (e.g., PROD buffer → buffer list → stacks).
    if (!isAtStacksTopLevel()) {
      await navigateToStacksTopLevel(stepTimeoutMs);
    }

    // Delete the card this run created (#84). Best-effort — a failed sweep
    // never blocks restoring APEX.
    if (cardCreated) {
      try {
        if (await openCardList()) {
          if (!(await deleteLastCardMatching(command))) {
            console.warn(`[APXM BufferRefresh] could not delete created card "${command}"`);
          }
          await exitEditMode();
          if (!isAtStacksTopLevel()) {
            await navigateToStacksTopLevel(stepTimeoutMs);
          }
        }
      } catch (cleanupError) {
        console.warn('[APXM BufferRefresh] card cleanup failed:', cleanupError);
      }
    }

    // Always restore container styles — no visual leak
    restoreContainerStyles(container, saved);
  }
}
