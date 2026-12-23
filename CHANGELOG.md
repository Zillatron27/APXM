# APXM Changelog

## 1.4.0 (2026-12-23)

### Added

- **Inventories panel on the Status tab** — your fullest stores, with a new INV tab listing every exchange warehouse, base (with its planet's warehouse beside it), other planet warehouse and ship, filtered by type or searched by name (based on rPrun's `XIT INV`) (#128)
- **Inventory contents** — tap a base, warehouse or exchange in the inventories, or a base's INV or WAR bar, to see its weight, volume and materials (#128)
- **Load and unload from an inventory** — an inventory's contents list your ships docked there or on their way, with UNLOAD and LOAD for docked ones, as on the ship's own sheet. A rocket on the INV tab marks these places: filled when a ship is docked, outlined when one is only inbound
- **Move between a base and its warehouse** — an inventory's contents have a MOVE TO WAR or MOVE TO INV button, which works like Load Cargo
- **Find a material** — search the INV tab for a ticker, e.g. RAT, to see how much you hold and where
- **Show, hide or collapse Status panels** — Settings > Status Panels turns any of the movable panels on or off. All of them can now be collapsed, and stay that way after a reload
- **Storage and warehouse bars on each base** — how full they are by weight or volume, whichever is fuller, with inbound cargo shown fainter. A full store says FULL, and a base about to fill before its next resupply says so, e.g. FULL IN 2D (based on rPrun's `XIT BS`) (#127)
- **Inbound ship cargo counts toward a base's burn** (matches rPrun's BURN) — cargo on your ships flying to a base's planet counts as stock in days remaining and need, with a per-base rocket toggle on the BURN sheet to exclude it (lit = counted, as in rPrun)
- **PENDING contracts filter** — contracts where you have a move: a condition you can fulfil now, or an acceptance waiting on you (requested by beta tester @aemuthi)
- The BURN sheet can filter its materials by RED / YELLOW / GREEN / INF (#38)

### Changed

- **CAT sort** — groups materials by category, as in APEX's inventories. It is in inventory contents and Load Cargo, where it replaces the OTHER filter, and in the Empire panel, where it replaces TYPE. Load Cargo's filters no longer show counts, to make room
- Load Cargo's button counts what you picked, e.g. LOAD 3 SELECTED, including materials the current filter hides. It stays in place when the list gets shorter, and the result stays on screen when nothing is left to load
- Detail sheets open to a fixed height, so buttons stay put when you switch or filter
- Filters have a larger tap area on every screen
- Settings moved from the tab bar to a cog in the header, next to the notifications bell, to make room for INV
- PROD shows the count when every building is running, e.g. a green 15/15, instead of a tick
- Contracts filter ACTIVE is now **CLOSED** and follows the game's own status: it shows accepted, in-progress contracts only. Offers not yet accepted show under PENDING when the acceptance is yours, otherwise under ALL. The Contracts tab now opens on ALL, like the other tabs
- Cancelling an action in APEX's confirmation dialog now reports "Cancelled in APEX" instead of an unknown error
- Stock figures truncate rather than round, so they never show more than you hold
- Readability pass across all five themes (#27): dim labels, muted text, status colours, red badges and panel codes now meet 4.5:1 contrast. Panel codes (`BS`, `FLT`, `CONT` …) are grey, as in APEX

### Fixed

- **Base refresh claiming success without data** — it reported success after a fixed 1.5s whether or not anything had arrived. It now finishes when the base's workforce and production arrive, usually in under half a second, and shows an error if they don't. Refreshing a base again before reloading the page finishes at once, because APEX only sends that data once per page load
- **Base refresh failing while APEX is still loading** — it now waits for APEX to finish
- **Old burn data shown as just updated** — loading APEX marked every base "updated", even when its workforce and production came from the cache and could be a day old. Each base now shows when those last arrived ("cached · 3h ago"), and the 24-hour cache limit applies to each base separately
- **Layout stretching sideways on long-press** — in Firefox, selecting text near the right edge no longer pushes the layout off the screen (#124)
- **Send Ship arrival time on flights over a day** — the arrival clock ignored the days, so it could read 24 hours or more early
- **Empire sort** — materials with no known category sorted first instead of last
- **Cargo and fuel bars** — long figures, e.g. 432.0 / 682.0 t, no longer run into the bar beside them
- **Load Cargo rows** — rows tagged INV, WAR or SHIP no longer run off the side of the narrowest phones
- **Phantom shortage on balanced materials** — a base making exactly as much of a material as it uses could show a red rate, a need of +1 and count as GREEN; it now shows no need and counts as INF
- **Planet warehouses in Load Cargo and Refuel** — stock in a warehouse on the planet your ship is at is now offered; before, only the base store and exchange warehouses were (#125). A material held in both places is listed once for each, so you can load from either, and Load Cargo has INV and WAR filters
- **Keyboard opening in Send Ship** — picking a destination no longer brings up the on-screen keyboard over the flight controls (#126)

## 1.3.1 (2026-10-25)

### Added

- **STOP WAITING** on the confirm bar — ends a manual-confirm wait when APEX's dialog can't be reached. While APEX's dialog is still asking, it taps APEX's cancel (never confirm); the action fails, the buffer closes and other actions are available again without a reload

### Changed

- Base refresh buttons are disabled while another action is driving APEX, instead of accepting a tap that could collide with it

### Fixed

- **Refreshes bypassed the action lock** — a base refresh, a second base's refresh, or the auto-refresh after login could run at the same time as a contract, ship or alert action and navigate APEX out from under it, sometimes leaving APEX hidden. Refreshes now take the shared lock, and the startup auto-refresh retries if an action is running
- **Actions stuck on "Another action is already running" until reload** — a feedback wait never ended if APEX removed the dialog (or anything above it) mid-action. The wait now ends on removal at any level, and the progress wait times out after 60s with "Action feedback lost — check APEX"
- **FIO data load stopped partway on a malformed response** — an unreadable FIO response body escaped the client's error handling; it is now reported as a parse error and the remaining data loads
- **Cached data could replace live data at login** — game data arriving while the cache was being read was overwritten by the older cached copy and its bases shown as cached. Cache now never replaces live or FIO data
- **Duplicate production orders and base platforms** — a repeated order-added or platform-built message added the entry twice; entries are now matched by id
- **Workforce of removed bases kept in cache** — workforce for a demolished or abandoned base is dropped when the site list arrives
- **Ships departing or arriving mid-session not tracked** — flight start and end messages were listened for under the wrong names; a departure now shows its flight and ETA, and an arrival clears it instead of leaving the ship parked at its origin
- **Buildings not updated mid-session** — new buildings were discarded (wrong message shape), and repairs and demolitions were ignored; a repaired building now clears its REPAIR age and a demolished one leaves the list
- **Demolishing a base's last production line kept it burning** — an empty per-site production list now clears that base's lines
- **One malformed entry dropped a whole list** — a bad item in a game message is skipped instead of discarding the rest
- **Closing the send-ship sheet while the route was computing locked APXM** — the Flight Control session opened after the sheet closed was never closed, holding the action lock until reload; it is now closed as soon as it opens
- **FIO refresh showed stale data as fresh** — every base was stamped "FIO, just now" even when the refresh fetched nothing; bases are only stamped when FIO data was actually written, and never over live game data
- **FIO-only bases showed core, habitation and storage buildings as needing repair** — FIO buildings now carry their real category (CM, HB1–HB5, HBB/HBC/HBM/HBL, STO/STA/STE/STV/STW)
- **Burn counted workers who don't consume** — one-pop tiers (a game quirk) and homeless workers after demolishing housing no longer add consumption
- **Refuel and LOAD sometimes one unit short** — floating-point division could round 15 down to 14
- **FIO materials missing weight or volume broke refuel and LOAD maths** — such records are now skipped, and a stalled FIO request times out after 15s instead of spinning forever
- **Threshold settings accepted an empty field** — clearing one box let an out-of-order set of thresholds be saved
- **MARK ALL READ reported failure when it worked** — it waited on alerts APEX can't reach for you
- **Fleet panel, IN TRANSIT count, repair age and contract deadlines went stale** — they now follow flight changes and count down as time passes
- **Closing a detail sheet could close the next one opened straight after it**; the close button's screen-reader label now names the open sheet
- **Buffer cleanup could tap an unrelated Cancel button or delete your own card** — cleanup only touches the add-card form and the card APXM itself created

## 1.3.0 (2026-08-28)

Notifications

### Added

- **Notifications view** (#94) — a bell in the header, with an unread badge (capped at 9+), opens the full alerts list from any tab. Any tab tap closes it. The Status-tab Alerts panel is retired; saved panel orders are healed on load
- **Alert rendering** (#90) — every alert type has a short label with a severity colour (PRODUCED, ARRIVAL, ORDER, CONT, ELECTION …), a material ticker tile where the alert names one, and a readable template
- **Tap-through** (#91) — alerts whose target exists open it directly; the row carries a keycap naming the sheet it opens (`SHIP ›`, `CONT ›`, `PROD ›`, `BURN ›`). Ship-built alerts open the new ship once it is in the fleet
- **Context-aware unread counts** (#92) — the badge counts the unread alerts of the context you are in; alerts from a corporation context are counted separately, not mixed in
- **Mark all read** (#93) — clears every unread alert by driving APEX's own NOTS buffer off-screen; the tap is the commit, APXM never sends the message itself
- **Ship names in alerts** — arrival rows show the ship's name rather than its registration

### Fixed

- **Burn showed 0 inventory / 0d for slow-burn consumables** (#102) — the store amount on the wire is a whole number; the fraction already drawn for a workforce need is carried separately (`remainingAllocation`) and is now counted. Fractional stock and rates under 0.1/d display with the precision they need instead of `0` / `-0.0`
- **Internal material identifiers shown to the user** (#103) — `pioneerLuxuryDrink`-style names are never displayed; every material resolves to its ticker, or a `?` placeholder when the materials database can't resolve it
- **Alert type labels rendered without colour** — the label colour classes referenced a theme token namespace that doesn't exist

### Changed

- Burn rows no longer show a material name line under the ticker; the expanded row keeps the in/out/workforce breakdown
- Header: version and data status stack beside the logo; the right side holds only actions

## 1.2.2 (2026-08-27)

### Fixed

- **Alerts list wiped when an alert was read in APEX** (#106) — the server confirms a mark-as-read with a partial alert list; APXM treated it as the full list. Alerts are now merged.
## 1.2.1 (2026-08-27)

### Fixed

- **APXM never activated on Android Firefox in Desktop site mode** (#98) — the mobile guard checked pointer style only, which Firefox's desktop mode spoofs away, while PrUn only serves the desktop APEX client to that mode. The guard now also accepts touch hardware (`navigator.maxTouchPoints`). The `?apxm_debug` overlay reports which signal activated APXM

## 1.2.0 (2026-08-19)

Ship actions

### Added

- **Ship unload** (#25) — unload a docked ship's hold from the ship sheet; cargo bars update from the game's own data. Gated buttons state the reason ("Hold is empty" / "In transit — dock to unload")
- **Refuel** — SF and FF refuel from the ship sheet, sourced from the largest local stock; amount = tank deficit capped by stock
- **Load cargo** (#87) — picker with ALL/CONS/OTHER filters, additive quick-amount chips, and live per-row capacity that shrinks as you select; over-capacity is unreachable
- **Send ship** — pick a destination, review APEX's computed route (duration, distance, fees, fuel, damage), set reactor/fuel usage, route preference and options, then SEND. The ship's SFC form is driven off-screen; the SEND tap is the commit
  - Duration shows the local arrival time in brackets ("2h 54m (17:38)"), matching the fleet list
  - Reactor chips are labelled with the real percentages of that ship's slider band; fuel chips offer MIN/2/5/10/25% targets, rescaled into the band when a ship can't reach them
  - STL fuel use over 50% of the tank shows the consumption figure, fuel readout, and active chip in red (not enough fuel for a return leg)
- **Buffer-card cleanup** (#84) — every card APXM creates while driving an action or a base refresh is deleted on the way out; a card you created yourself with the same command survives. Dev builds add a Buffer Cards sweep tool in Settings for existing cards

### Fixed

- **Contract filter taps reverting to ALL** (#81, reported by @aemuthi) — tapping the second of the two contract filters collapsed the selection to ALL. The collapse rule is removed; the tapped filter always lights up. The fleet filter bar had the same latent behaviour
- **Loan contracts showed no amounts** (#89) — loan instalments now display the amount paid (repayment + interest) in the contract's own currency, for every condition state. Reputation conditions show their signed change

### Changed

- **Theme coverage** — cargo/fuel bars and the WS/FIO data-source badge now follow the theme presets; the Colorblind preset renders them in CVD-safe Okabe-Ito colours. Default themes are unchanged
- **Settings pickers** — the segmented option groups (refresh mode, currency, material theme) use the standard button styling, with hover/press feedback on every segment
- **Consistent deadlines** — the Status contracts list shows the same deadline format as the Contracts tab ("5h", not "Today")
- Under the hood: duplicated time formatters consolidated, dead code removed, minor styling drift fixed

### Notes

- Tests: 764
- Ship actions follow the action-authorisation rule: every commit is a deliberate user tap; APXM never sends messages to the game server


## 1.1.0 (2026-08-13)

The contract actions release: APXM's first game actions, plus a wave of quality-of-life features — all device-tested live.

### Added

- **One-tap contract actions** (#73) — ACCEPT, REJECT, per-condition FULFILL, and Request Termination straight from the contract sheet. APXM drives the native CONT buffer off-screen and clicks APEX's own button — your tap is the commit, and the sheet updates live from the game's own data with no refresh. When APEX has an action gated (a shipment still in transit, insufficient stock), APXM's button greys out and the condition shows the game's `pending` status instead of failing silently
- **Alerts panel** (#72) — APEX notifications (the NOTS data) surfaced on the Status tab as a collapsible, reorderable panel showing your unread alerts, formatted per notification type
- **Primary currency override** (#63) — a Settings picker to headline the liquidity pane in AIC/CIS/ICA/NCC instead of your faction's currency
- **Condition locations** — contract conditions now show where they happen ("→ Antares IV - Life"), for every condition type, matching the game's own text

### Notes

- Tests: 651
- Contract actions respect the action-authorisation rule: every commit is a deliberate user tap; APXM never sends messages to the game server

## 1.0.2 (2026-08-13)

Patch release — three fixes, no new features.

### Fixed

- **Contract list ordering** (#76) — contracts sharing an expiration (most visibly the never-expiring set) now sort deterministically: newest-created first within the tie, with the contract ID as a final tiebreak, so the list no longer reorders between renders
- **"Infinityd" on base cards** (#75) — a base whose burns are all net-positive now shows ∞ on its BURN tile instead of the literal string "Infinityd"; all days-remaining displays share one formatter, and the status-tab burn badge's "OK" for infinite burn now also reads ∞
- **In-session data staleness is now detected and shown on the data indicator** (#7, partial) — if the game connection goes silent for 10 minutes (backgrounded phone, suspended tab, network blip), the data-source light and per-site staleness lines degrade to their stale state instead of silently showing drifting numbers; any fresh game message clears it

### Notes

- Tests: 601

## 1.0.1 (2026-07-06)

Bugfix release for the first public wave.

### Fixed

- **Logged-out first use** (#64) — APXM now stays out of the way while APEX shows its login screen, instead of covering the login form and then showing a misleading "isn't receiving game data" error. Log in as normal and APXM appears once your session starts
- **DryDock material tints** (#61) — the DryDock theme's agricultural products, basic/luxury consumables, and liquids tiles now use the rPrun colours (agricultural products reads green, not stock red)

### Notes

- Tests: 450

## 1.0.0 — Retro Terminal (2026-06-18)

The 1.0 release: a full visual redesign and a reworked, customisable Status tab.

### A new look — "Retro Terminal"

- Every screen is rebuilt as squared-off terminal windows: 1px borders, hard corners, IBM Plex type (Sans for structure, Mono for all data), an amber accent, and colour-coded status. The fonts are bundled, so it renders identically everywhere, offline. The five colour themes and the way they're applied are unchanged

### Status tab

- **Pinned overview** — your company and liquidity, plus a new at-a-glance attention bar (BURN / PROD / IN TRANSIT counts, each tapping through to its tab), sit at the top
- **Customisable panels** — drag the handle on the Bases, Fleet, Contracts, and Empire panels to reorder them; your layout is remembered
- **Empire burn moved here** — the empire-wide material rollup is now a collapsible panel on Status (sortable by Type / Status / A–Z / Z–A), freeing the Base tab to focus on individual sites
- Base rows are denser, and tapping a base's BURN / REPAIR / PROD chip drills straight into its detail

### Repair detail

- Tapping a base's REPAIR tile now lists every repairable building with an age gauge that fills toward your repair threshold (green → yellow → red, with tick marks at your day settings) and the days since its last repair

### Contracts

- The contracts screen is a dense list that drills into a read-only contract detail sheet — partner, timing, acceptance status, and dependency-aware conditions. Fulfil / accept / reject actions are coming in a later update

### Notes

- This remains an observe-and-prepare tool — no change to the read-only data model
- Tests: 448

---

## 0.2.0-beta3 — Base Drill-Down Sheets (2026-06-15)

Tapping a base's status now drills into detail.

### Features

- **Base drill-down sheets** (#52, #54) — tapping a base's BURN, REPAIR, or PROD tile opens a detail sheet that slides up over the current view. PROD shows a phone-first, read-only production view: each building with its running/capacity count and its orders — producing ones first with a QUEUE divider, then waiting — each with live ETA, % done, and recurring/halted state. BURN opens the material breakdown that used to expand inline. REPAIR is a placeholder for now (the current oldest-building figure), pending its own design
- **Tap the logo to go home** (#51) — the APXM logo in the header returns you to the Status view
- **Clearer tappable tiles** (#53) — status tiles you can drill into now have a raised, physical "key" look that presses in when tapped, so it's obvious which tiles do something (touch has no hover to hint at it)

### Changes

- **Base cards no longer expand inline** — every BURN / REPAIR / PROD tile now drills into its own detail sheet instead. More consistent, and it scales as more detail moves into drill-downs

### Internal

- Removed the dead StatusPanel prototype (the original floating-corner panel, long superseded by the current shell + tabs) and the BurnSummaryList it used
- Friendly building names are derived from the production-line type key, matching APEX's labels
- Tests: 402 → 422

---

## 0.2.0-beta2 — Base Status, Empire Burn & Reference Data (2026-06-13)

Bundles two waves of work shipped since the theme release.

### Features

- **Empire-wide burn aggregation** (#4) — the BASE tab has a SITES / EMPIRE toggle. EMPIRE mode rolls every base into one list, one row per material: total inventory, net daily rate, days remaining, and the total amount to buy across the whole empire. A producing base offsets consumers, so days-remaining is whole-empire stock over whole-empire net rate (not an average of per-site figures), and a net-produced material reads as surplus
- **BURN / REPAIR / PROD base status** (#24) — base cards and the dashboard now show three status indicators per base, not just burn. The BURN tab is renamed BASE. Repair age is tracked per base against configurable threshold/offset settings; production status is shown alongside
- **Capacity-aware production status** (#36) — the PROD indicator reflects how much of a base's production capacity is actually running, surfacing idle CapEx at a glance
- **Indicator-aware base filters** (#37) — the RED / YELLOW / GREEN filters match the worst of any indicator (burn, repair, or production), so the filter answers "which bases need attention for any reason". Unknown indicators never drag a base's tier up or down
- **Company identity & liquidity** (#26) — a company-name header with a condensed, expandable liquidity list (ledger-aligned rows, smooth expand/collapse)
- **Material names in burn rows** (#2, partial) — tapping a burn row expands a detail line with the material's full name and its in/out/workforce rate breakdown. Names come from a cached public FIO materials database, so they resolve even without FIO account credentials configured
- **DryDock material theme** (#34) — a third material-tile theme: neon-sign style with the category colour as a bright border and text on a dark fill. Selectable in Settings alongside PrUn and rPrUn

### Changes

- **Filter selections survive tab switches** (#24) — burn, fleet, and contract filter choices persist as you move between tabs (and reset on reload, so a stale filter can't silently hide data)
- **Settings: Cached Data merged into the FIO Data pane** — the clear-cache control now sits with the FIO refresh as one "data freshness" pane, instead of a separate card

### Internal

- **FIO public reference data** (#2) — anonymous (no-auth) client for the materials and exchange endpoints, cached to extension storage (materials 7 days, CX prices 1 hour) and refetched automatically after an extension update. CX prices are cached and exposed via a lookup for a future inventory-valuation UI. Buildings and recipes remain deferred under #2
- Site and empire burn rows are built by one shared helper, so they classify days-remaining, urgency, and need identically
- The `MaterialTheme` type is now owned in one place (the palette module) and re-exported, removing a duplicate definition
- Tests: 320 → 402

---

## 0.2.0-beta1.4 — Theme System (2026-06-06)

### Features

- **Selectable UI themes** (#22) — five presets (PrUn, DryDock, CRT, Vivid, Colorblind) shared with Helm to unify the visual language across the 27bit tools. Pick a theme in Settings → Theme; the choice persists across sessions and applies instantly
- **CVD-safe burn indicators** — the Colorblind preset remaps critical/warning/ok/surplus burn colours to a CVD-safe Okabe-Ito palette (vermillion / yellow / bluish-green / sky blue), so the ~8% of users with red-green colour vision deficiency get legible burn status

### Internal

- Theme tokens are driven by CSS custom properties on the document root (inherited into the Shadow DOM); Tailwind chrome/status tokens now resolve to those vars
- Burn components migrated from ad-hoc Tailwind colours to the themeable `status-*` tokens

---

## 0.2.0-beta1.1 — Burn Fixes & Desktop Polish (2026-03-30)

### Bug Fixes

- **Burn calculation: exclude started orders** (#12) — started (in-progress) production orders are no longer included in rate calculations. Their inputs are already deducted from inventory; including them double-counted rates for materials both produced and consumed on the same planet
- **Burn display: near-zero net rates** — floating-point noise from balanced production chains no longer produces billion-day countdowns. Net rates below 0.001 units/day are treated as zero
- **Planet name derivation** (#13) — unnamed planets in named systems now display derived names (e.g. "Metis b" instead of "LS-014b") in burn view, fleet view, and desktop bridge data
- **ACTS button reactivity** — ACTS buttons in burn/fleet panel headers now show/hide immediately when rprun features setting changes, without needing to close and reopen the panel
- **Liquidity panel state** — expanded/collapsed state persists across menu close/reopen

### Features

- **Panel settings persistence** — burn and fleet panel filter toggles, sort mode, expand/collapse state, and section collapse all survive page refresh
- **Larger ship chevrons** — chevrons scaled up at all zoom levels for visibility. Status grid cells enlarged to match
- **Liquidity alignment** — amounts left-justified to match menu style

### Internal

- Shared address utility (`lib/address.ts`) consolidates three redundant name resolution functions
- Bump `@27bit/helm` v0.8.0 → v0.10.1
- Tests: 308 → 320

---

## 0.1.2-b8 — Fleet & Burn Panel Polish (2026-03-24)

### Features

- **Fleet panel filter buttons** — IDLE and TRANSIT toggle filters in the header, matching burn panel pattern
- **Fleet panel collapsible sections** — Idle and In Transit sections are individually collapsible with chevron indicators and ship counts. Collapse All / Expand All toolbar button
- **Fleet panel sort** — dropdown selector with ETA (default), Name (alphabetical), and Cargo (weight capacity, largest first) sort modes
- **Burn panel sort** — cycle toggle between Burn (urgency, default) and A–Z (alphabetical by planet name)
- **Ship location names** — fleet panel now shows friendly planet names (e.g. "Agamemnon", "Phobos") for idle ships using Helm's FIO planet search index, instead of raw natural IDs (e.g. "ZV-759d")

### Bug Fixes

- **CX station labels** — `systemDisplayName` now returns the station NaturalId (e.g. "ANT") instead of ComexCode (e.g. "AI1"). FIO data has NaturalId as the human-friendly label. Affects all CX labels: fleet panel, ship panel, ship tooltips, warehouse dropdown, transit routes
- **Burn panel infinity display** — materials with infinite days remaining (net positive production) now show ∞ instead of — (em dash). The `formatDays` function already handled Infinity correctly but the caller was converting Infinity to null before passing it
- **Fleet sort dropdown focus** — select element blurs after value change to prevent stealing Escape key from panel dismiss

### Tests (283 → 303)

- **classifyBurnStatus** — 10 new tests: empty input, all-Infinity consuming, threshold boundary conditions (at/below/above critical and warning), output type exclusion, mixed workforce+input priority
- **Entity store batch mode** — 9 new tests: mutations don't trigger Zustand subscribers during batch, single flush on endBatch, shadow state reads during batch, no-op endBatch, setAll/removeOne/clear/setFetched in batch mode
- **Empire state** — `makeSnapshot` test helper updated with all current BridgeSnapshot fields (screens, screenAssignments, burnThresholds, companyName, primaryCurrency, warehouses, siteBurns, rprunDetected, rprunFeaturesDisabled)
- **useSiteStaleness** — extracted `deriveStaleness()` as a testable pure function, eliminated drifted test copy that had different return shape from the actual hook. Tests now call the real derivation logic

---

## 0.1.2 — Buffer Refresh & Caching (2026-02-11)

### Features

- **Per-site buffer refresh** — refresh button on each SiteBurnCard opens the corresponding `BS` buffer in APEX to populate burn data without manual navigation. Replaces the previous "open PRD and WF buffers" workflow.
- **Buffer refresh engine** — programmatic DOM manipulation to open/close APEX buffers, wait for WebSocket data response, and clean up. Same technique rprun uses for XIT BURN.
- **Batch and auto refresh modes** — sequential multi-site refresh and automatic refresh on login, accessible via `?apxm_refresh=batch|auto` URL param for internal testing only. No UI surface in production.
- **Entity store persistence** — all entity stores now persist to `browser.storage.local` with 24-hour TTL and 2-second debounced writes. Cache rehydration on startup provides instant data while waiting for FIO/WebSocket.
- **Per-site staleness indicators** — each SiteBurnCard shows its own data freshness (cached/FIO/live) independently. Refreshing one base no longer flips all indicators to "updated."
- **Clear cached data** — new button in Settings to purge locally cached entity data.
- **Cash balance pane** — balance display in status view.

### Bug Fixes

- Fix FIO staleness indicator never appearing — conditional clear in `CLIENT_CONNECTION_OPENED` preserves cache/FIO data on first WS connection
- Fix all sites jumping to "updated" when one site is buffer-refreshed — per-site source tracking replaces global store-level `dataSource` for staleness display
- Fix burn view stuck loading without FIO key

### Changes

- Empty state text updated from "open PRD and WF buffers" to "tap refresh or open BS buffer in APEX"
- Batch "Refresh All" button removed from BasesView (was only visible in batch mode)
- Auto-refresh progress bar removed from Header (was only visible in auto mode)
- Debug panel mode selector removed (function retained in codebase but not wired up)
- Clear cache button hover color changed from red to yellow for consistency with other settings buttons
- `BUILD_VERSION` and `formatRelativeTime` extracted to shared modules

---

## 0.1.1 — Loading States & Settings (b1–b10)

### Features

- **Unresponsive APEX detection** — 5-second timeout detects when APEX fails to load (maintenance, broken update, network issue). Shows red "APEX isn't responding" instead of indefinite "Connecting to APEX..." pulse. Clears automatically if APEX loads late.
- **Connection-aware loading indicators** — DataGate component and inline mini-list checks distinguish "waiting for data" from "genuinely empty." FIO-only mode shows stable "Waiting for APEX connection..." for non-FIO stores instead of false empty states.
- **Burn threshold settings** — configurable critical/warning/resupply day thresholds in Settings view. Need calculation uses resupply target instead of warning threshold. Validates critical < warning <= resupply.
- **Desktop guard** — APXM only activates on touch devices (`pointer: coarse`). Use `?apxm_force` URL param to override for desktop testing.

### Bug Fixes

- Fix React error #185 (maximum update depth exceeded) during login message burst — entity store shadow batching + macro task scheduling reduces ~60 setState calls to 7 per batch
- Fix debug overlay (`?apxm_debug`) not appearing — replaced 15-second self-healing timer with persistent MutationObserver, re-append overlay after shadow host mount
- Fix Chrome "Extension context invalidated" unhandled promise rejections after service worker teardown — global rejection handler suppresses leaks from WXT framework internals
- Fix burn UI not updating when thresholds change (reactivity)
- Fix settings rehydration dropping new fields — deep-merge persisted settings so new fields get defaults

### Internal

- Decouple message handlers from bridge registration (local Map instead of bridge-registered callbacks)
- `__DEV__` build flag for production log stripping — all logging routed through `logger.ts`
- Entity store batch API (`beginEntityBatch`/`endEntityBatch`) for bulk message processing without per-mutation renders
- Browser storage adapter with context invalidation guard for graceful MV3 lifecycle handling
- `useConnectionStatus` hook for consistent connection state derivation

---

## 0.1.0 — Pre-release (b25)

### Orion Validation (b24–b25)

- Fix interceptor race condition — polling for interceptor readiness now runs unconditionally, not just in debug mode (caused silent failure on Orion)
- Improve empty state messaging — show "Awaiting data..." instead of misleading "All supplies OK" / "No active burns" when stores are unpopulated
- First confirmed working build on Orion (iOS)

---

## 0.1.0 — Pre-release (b23)

First build submitted to Firefox AMO. Mobile-optimized overlay for Prosperous Universe that reads game state via WebSocket interception + FIO REST API.

### Core Infrastructure

- WebSocket interceptor with Socket.IO double-decode (engine.io + socket.io framing)
- Cross-world message bus with Firefox Xray wrapper compatibility
- Zustand entity stores (sites, storage, workforce, production, contracts, flights)
- Message handlers for 20+ PrUn WebSocket message types
- FIO REST API integration with sequential fetch and rate-limit awareness
- Data source tracking (websocket vs FIO) with websocket-always-wins priority
- Desktop guard — mobile-only by default, storage override for desktop testing
- Maintenance/downtime detection
- Diagnostics overlay (URL param activated) for debugging data flow

### Views

- **Status** — connection state, message count, data source indicators
- **Burn** — per-site material burn rates with urgency classification (critical/warning/ok/surplus), inventory days remaining, purchase need calculation
- **Fleet** — ship cards with flight progress and destination
- **Contracts** — contract cards with condition status
- **Settings** — FIO API key management, burn thresholds, theme selection

### UI

- Phone-first navigation shell with tab bar
- Material ticker tiles with PrUn-accurate category colors
- Three color themes (Terminal Green, Amber CRT, Cool Blue)
- SHOW APEX floating bar to toggle back to native APEX
- Touch-optimized: 44pt+ targets, no hover dependencies

### Bug Fixes (b22 → b23)

- Fix FIO data overwriting live websocket data (TOCTOU race in populate guards)
- Fix stale FIO production lines persisting after websocket updates (demolished buildings showing phantom burn)
- Fix PRODUCTION_ORDER_REMOVED silently dropping all messages (wire format mismatch)
- Fix ACTION_COMPLETED dispatch routing
- Fix React error #185 from unbatched setState during login burst
- Fix production order handler format expectations
- Fix SHOW APEX bar regression after overlay changes
