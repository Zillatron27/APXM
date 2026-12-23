# APXM

APXM is a mobile browser extension for [Prosperous Universe](https://prosperousuniverse.com) that overlays mobile APEX with a modern touch-optimised interface. It shows your empire status auto-magically and lets you control ships, manage inventories and work with contracts directly from the overlay.

Part of the [27Bit Industries](https://27bit.dev) tool suite for Prosperous Universe. More screenshots on the [APXM page](https://27bit.dev/apxm/).

## Features

Overlays the APEX mobile interface with a touch-focused UI while the underlying game client keeps running.

- **Status Dashboard** — At-a-glance summary of bases, fleet, contracts, inventories, empire burn and cash. Drag panels to reorder them and collapse or hide the ones you don't need.
- **Detail Views** — Tap any base, ship, contract or inventory for a full sheet: production lines with live ETAs, per-building repair guidance, ship cargo and fuel, and contract conditions.
- **Base Status** — BURN / REPAIR / PROD indicators per base: days of supplies left, days since last repair, production lines running. Storage bars show how full each base and its warehouse are with warnings before a base fills up.
- **Burn Tracking** — Material burn rates per base and across your empire, with adjustable warning levels. Cargo on ships heading to a base counts towards its days of supplies.
- **Inventories** — Every base, warehouse, exchange and ship in one list, with how full each one is. Search a ticker to see where you hold that material and how much is in each location. Rocket icons mark where your ships are docked or currently heading.
- **Move Cargo** — Load and unload docked ships, or move stock between a base and its warehouse. The space left updates as you pick.
- **Fleet Overview** — Ship status, destinations, ETA countdowns, condition, cargo and fuel bars.
- **Ship Actions** — Send a ship: pick a destination, check the route, time, fees and fuel, then go. One tap refuel when docked where you have fuel. NO SLIDERS >:|
- **Contract Monitoring** — Conditions, deadlines and locations for every contract.
- **Contract Actions** — Accept, reject or fulfil contracts, and request termination directly from the contract sheet.
- **Notifications** — A bell with your unread count opens all your alerts. Tap a ship, base or contract alert to go straight to it.
- **Company & Liquidity** — Company identity and cash balances with selectable primary currency.
- **Fresh Data** — Base data shows its source (live / FIO / cache) and age, so you know when not to trust it. Refresh a base without switching back to APEX or add your FIO details to load that data at startup.
- **UI Themes** — Five presets shared with Helm and DryDock — PrUn, DryDock, CRT, Vivid, Colorblind — including a CVD-safe status palette.

## Screenshots

| Status Dashboard | Inventories | Load Cargo | Ship Actions |
|:---:|:---:|:---:|:---:|
| <img src="https://27bit.dev/apxm/shots/apxm_status_1.png" width="200" alt="APXM status dashboard with company, attention bar, inventories and bases"> | <img src="https://27bit.dev/apxm/shots/apxm_inventories.png" width="200" alt="List of bases, warehouses, exchanges and ships with how full each one is"> | <img src="https://27bit.dev/apxm/shots/apxm_load_cargo.png" width="200" alt="Picking cargo to load, with the weight and volume left on the ship"> | <img src="https://27bit.dev/apxm/shots/apxm_fleet_detail.png" width="200" alt="Ship detail with cargo, fuel and buttons to unload, load, refuel and fly"> |

## How It Works

Install the extension, open [prosperousuniverse.com](https://prosperousuniverse.com) and log in as normal. On a touch device APXM takes over the screen; the APEX client keeps running underneath. **SHOW APEX** in the header drops you back to the game's own UI at any time.

When you load a ship or fulfil a contract, APXM opens the matching APEX screen behind the scenes, fills it in and presses APEX's own button. It only does this when you tap.

## Technical Stuff

APXM intercepts the WebSocket connection between APEX and the game server using a main-world content script injected before PrUn loads. Messages are decoded through Socket.IO's double-encoding layer (engine.io + socket.io framing) and fed into typed Zustand stores. The React overlay renders from those stores.

The interception and message bus code lives in `@prun/link`, a shared library from the 27Bit toolset (currently private).

```
APEX <-> Game Server (WebSocket/Socket.IO)
          | (observed, never modified)
     @prun/link decoder
          |
     Zustand stores
          |
     APXM React UI
```

## Platforms

| Platform | Browser | Notes |
|----------|---------|-------|
| iOS / iPadOS | Orion (Kagi) | Install via the AMO listing |
| Android | Firefox | Install via the AMO listing |
| Android | Kiwi | Install via the Chrome Web Store |


## Install

Firefox (Android) and Orion (iOS): [Firefox Add-ons (AMO)](https://addons.mozilla.org/en-US/firefox/addon/apxm/)

Chrome and Kiwi (Android): [Chrome Web Store](https://chromewebstore.google.com/detail/apxm/ioiiigjopajjdhfcdmdhlcmkhbpdfdec)

Release history: [CHANGELOG.md](CHANGELOG.md) · [GitHub Releases](https://github.com/Zillatron27/APXM/releases)

## Build From Source

Requires Node.js 22+ and pnpm 10+ (`corepack enable` picks up the pinned version).

> **Note:** the `@prun/link` dependency is currently a private repository, so building from source is limited to collaborators for now. The AMO listing includes the reviewed source bundle for each release.

```bash
pnpm install
pnpm run build            # Chrome MV3 -> .output/chrome-mv3/
pnpm run build:firefox    # Firefox MV2 -> .output/firefox-mv2/
pnpm run test             # Run test suite
```

### Development

```bash
pnpm run dev              # Chrome with hot reload
pnpm run dev:firefox      # Firefox with hot reload
```

### Package for Distribution

```bash
pnpm run zip              # Chrome zip
pnpm run zip:firefox      # Firefox zip + sources zip (for AMO)
```

## Feedback

Found a bug or have a feature idea? [Open an issue](https://github.com/Zillatron27/APXM/issues/new/choose)

## Tech Stack

- [WXT](https://wxt.dev) — cross-browser extension framework (Vite-based)
- `@prun/link` — shared WebSocket interception library (private)
- React 19 + TypeScript
- Zustand — state management
- Tailwind CSS — mobile-first styling
- Vitest — unit tests

## Acknowledgments

APXM is inspired by and built on the shoulders of giants — it wouldn't exist without the work that came before it.

**[Refined PrUn (rprun)](https://github.com/refined-prun/refined-prun)** — APXM's understanding of APEX's internal message protocol, DOM structure, and buffer management draws from rprun's prior work.

**[FIO (Prosperous Universe Community API)](https://doc.fnar.net)** — FIO provides the game data (materials, buildings, recipes, planet data, exchange prices) that makes tools like APXM, Helm and others possible.

**[jackinabox86](https://github.com/jackinabox86)** — the repair and production status engines, the ACT action engine and the mobile buffer navigator are adapted from his APXM fork.

## License

MIT
