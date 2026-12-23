// Extracted from runner/step-machine.ts so a single implementation serves
// both the ACT step machine and one-shot passthrough actions (contract
// ACCEPT/REJECT — issue #73). Fire-and-observe: after a button click in an
// APEX buffer, watch the ActionFeedback overlay through progress /
// confirmation / success / error.

import { clickElement } from './_compat';
import type { PrunTile } from './runtime-types';

// APEX clears the progress state within seconds; a minute means the overlay
// is wedged (reconnect, buffer torn down) and waiting longer would hold the
// shared action lock until page reload.
const PROGRESS_TIMEOUT_MS = 60_000;
const FEEDBACK_LOST = 'Action feedback lost — check APEX';
const CONFIRM_ABANDONED = 'Stopped waiting for APEX confirmation';
const CONFIRM_CANCELLED = 'Cancelled in APEX';

// Ends the in-flight manual-confirm wait, if any. Set only while
// waitConfirmationResolved is pending — there is at most one, because the
// shared action lock allows one driven action at a time.
let abandonPendingConfirm: (() => void) | null = null;

/**
 * APXM-side escape from the manual-confirm wait (ConfirmBar's button). The
 * human wait has no timeout by design, so this is what guarantees the action
 * lock can always be released without a reload — e.g. when APEX's dialog is
 * unreachable. While APEX's dialog is still asking, it taps APEX's cancel so
 * no confirmable dialog is left behind; it never confirms. If the dialog has
 * already moved on (the user's CONFIRM landed), it clicks nothing and the
 * wait follows the real outcome. No-op when no wait is pending.
 */
export function abandonManualConfirmWait(): void {
  abandonPendingConfirm?.();
}

export async function waitActionFeedback(
  tile: PrunTile,
  autoConfirm: boolean,
  /**
   * Fired around the manual-confirm window (true right before the wait,
   * false when it resolves). The APXM shadow host is an opaque fullscreen
   * cover, so whoever runs the action must use this signal to make APEX
   * visible for the user's CONFIRM tap — the engine's own un-hide of
   * #container below is not enough on its own.
   */
  onManualConfirm?: (pending: boolean) => void
): Promise<string | undefined> {
  const firstOverlay = await $(tile.anchor, C.ActionFeedback.overlay);
  if (!firstOverlay) {
    return 'Action feedback overlay did not appear';
  }
  let overlay = await followProgress(tile, firstOverlay);
  if (!overlay) {
    return FEEDBACK_LOST;
  }
  if (overlay.classList.contains(C.ActionConfirmationOverlay.container)) {
    if (autoConfirm) {
      // The confirm label varies by action (a flight's says "start"), so it is
      // the one button that is not cancel. Any other count clicks nothing:
      // guessing here could tap the wrong button.
      const candidates = _$$(overlay, C.Button.btn).filter(btn =>
        !/cancel/i.test(btn.textContent ?? ''),
      );
      const confirm = candidates[0];
      if (confirm === undefined || candidates.length > 1) {
        return 'Could not identify the confirm button';
      }
      await clickElement(confirm);
      if (!(await waitConfirmationResolved(overlay, PROGRESS_TIMEOUT_MS))) {
        return FEEDBACK_LOST;
      }
    } else {
      // Manual confirm (the default): the user must tap APEX's CONFIRM
      // themselves. The buffer may be parked off-screen (openMobileBuffer
      // hides #container — CXPO leaves it hidden), so bring it on-screen for
      // the tap and restore afterwards. MTRA already shows the container, in
      // which case this save/restore is a no-op.
      const anchor = tile.anchor;
      const prev = { visibility: anchor.style.visibility, left: anchor.style.left };
      anchor.style.visibility = 'visible';
      anchor.style.left = '0px';
      onManualConfirm?.(true);
      let abandoned: boolean;
      try {
        abandoned = !(await waitConfirmationResolved(overlay));
      } finally {
        onManualConfirm?.(false);
        anchor.style.left = prev.left;
        anchor.style.visibility = prev.visibility;
      }
      if (abandoned) {
        return CONFIRM_ABANDONED;
      }
    }
    const nextOverlay = liveOverlay(tile, overlay);
    if (!nextOverlay) {
      // APEX swaps the dialog for its result in the same render, so nothing in
      // its place means it was dismissed. Only a person can have done that.
      return tile.anchor.isConnected && !autoConfirm ? CONFIRM_CANCELLED : FEEDBACK_LOST;
    }
    overlay = await followProgress(tile, nextOverlay);
    if (!overlay) {
      return FEEDBACK_LOST;
    }
  }
  if (overlay.classList.contains(C.ActionFeedback.success)) {
    await clickElement(overlay);
    return;
  }
  if (overlay.classList.contains(C.ActionFeedback.error)) {
    const message = _$(overlay, C.ActionFeedback.message)?.textContent;
    const dismiss = _$(overlay, C.ActionFeedback.dismiss)?.textContent;
    return dismiss ? message?.replace(dismiss, '') ?? undefined : message ?? undefined;
  }

  return 'Unknown action feedback overlay';
}

// The overlay to read next. APEX may restyle one element through confirmation,
// progress and result, or replace it at any of those points, so a detached
// overlay means looking for its replacement. The replacement must itself be in
// the document: if the whole buffer was removed, the old overlay is still
// findable under the detached anchor.
function liveOverlay(tile: PrunTile, overlay: HTMLElement): HTMLElement | undefined {
  if (overlay.isConnected) {
    return overlay;
  }
  const replacement = _$(tile.anchor, C.ActionFeedback.overlay) as HTMLElement | undefined;
  return replacement?.isConnected ? replacement : undefined;
}

// Waits out the progress state across replacements. Resolves to the overlay
// that left it, or undefined if feedback was lost or the time ran out. One
// deadline covers every replacement, so the wait stays bounded.
async function followProgress(
  tile: PrunTile,
  overlay: HTMLElement
): Promise<HTMLElement | undefined> {
  const deadline = Date.now() + PROGRESS_TIMEOUT_MS;
  let current: HTMLElement | undefined = overlay;
  while (current && !(await waitActionProgress(current, deadline - Date.now()))) {
    current = current.isConnected ? undefined : liveOverlay(tile, current);
  }
  return current;
}

// Calls onDetached once the overlay leaves the document by any route: its
// own removal, or removal of any ancestor. Watching only the parent's subtree
// misses the parent itself being removed, so this watches the whole body and
// asks isConnected, which is true exactly while the node is in the document.
function observeDetach(overlay: HTMLElement, onDetached: () => void): MutationObserver {
  const observer = new MutationObserver(() => {
    if (!overlay.isConnected) {
      onDetached();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return observer;
}

// Resolves true when the overlay leaves the confirmation state: (a) its own
// classList changes, or (b) it is detached, replaced by the next overlay or
// dismissed by CANCEL (the caller tells those apart). Resolves false when
// (c) the user abandons the wait from APXM, or (d) timeoutMs passes.
// A manual confirm passes no timeout: like waitAct(), a human decision is
// unbounded. After an auto-click it is machine time, so it is bounded.
function waitConfirmationResolved(overlay: HTMLElement, timeoutMs?: number): Promise<boolean> {
  if (!overlay.classList.contains(C.ActionConfirmationOverlay.container) || !overlay.isConnected) {
    return Promise.resolve(true);
  }
  return new Promise<boolean>(resolve => {
    let settled = false;
    const done = (resolved: boolean) => {
      if (settled) {
        return;
      }
      settled = true;
      attrObserver.disconnect();
      removalObserver.disconnect();
      clearTimeout(timer);
      abandonPendingConfirm = null;
      resolve(resolved);
    };
    const attrObserver = new MutationObserver(() => {
      if (!overlay.classList.contains(C.ActionConfirmationOverlay.container)) {
        done(true);
      }
    });
    attrObserver.observe(overlay, { attributes: true, attributeFilter: ['class'] });
    const removalObserver = observeDetach(overlay, () => done(true));
    const timer =
      timeoutMs === undefined ? undefined : setTimeout(() => done(false), timeoutMs);
    abandonPendingConfirm = () => {
      // Decide from the live DOM, not observer state: the class observer may
      // not have run yet for a transition that already happened.
      const stillConfirming =
        overlay.isConnected &&
        overlay.classList.contains(C.ActionConfirmationOverlay.container);
      if (!stillConfirming) {
        done(true);
        return;
      }
      // Matched by label, never position: the confirm button must be
      // impossible to hit from here. textContent is lowercase in APEX's DOM.
      const cancel = _$$(overlay, C.Button.btn).find(btn =>
        /cancel/i.test(btn.textContent ?? ''),
      );
      if (cancel) {
        (cancel as HTMLElement).click();
      } else {
        console.warn('[APXM] confirmation dialog has no cancel button; abandoning wait only');
      }
      done(false);
    };
  });
}

// Resolves true when the overlay leaves the progress state, false if the
// overlay is detached while in progress or stays there past the timeout.
// Unlike the manual-confirm wait this is machine time, so it is bounded.
function waitActionProgress(overlay: HTMLElement, timeoutMs: number): Promise<boolean> {
  if (!overlay.classList.contains(C.ActionFeedback.progress)) {
    return Promise.resolve(true);
  }
  if (!overlay.isConnected) {
    return Promise.resolve(false);
  }
  return new Promise<boolean>(resolve => {
    const done = (cleared: boolean) => {
      attrObserver.disconnect();
      removalObserver.disconnect();
      clearTimeout(timer);
      resolve(cleared);
    };
    const attrObserver = new MutationObserver(() => {
      if (!overlay.classList.contains(C.ActionFeedback.progress)) {
        done(true);
      }
    });
    attrObserver.observe(overlay, { attributes: true });
    const removalObserver = observeDetach(overlay, () => done(false));
    const timer = setTimeout(() => done(false), timeoutMs);
  });
}
