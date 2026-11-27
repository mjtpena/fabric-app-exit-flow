# Exit Flow

Calculate real venue capacity from floor area, licence, and hydraulic exit egress; count guests in and out at every gate; and run an evacuation drill with the largest exit lost.

![Screenshot](apps/exit-flow/docs/screenshot.png)


## This repository

```text
apps/exit-flow/   the app: React + Vite frontend, Rayfin data model (rayfin/), tests, demo walkthrough
shared/         shared package (@x10/shared): data store, sign-in runtime, UI kit, charts
tools/          deploy, seed, SQL and secrets-check scripts
```

Quick start (no Fabric tenant needed, runs in demo mode with sample data):

```bash
npm install
npm run dev
```

## The problem & standard

Venue licences often exceed what the exits can clear when one door is blocked or unavailable, while door staff still count on their fingers. Exit Flow combines three limits into one real safe capacity number:

1. **Floor area limit:** `floor(areaM2 / m² per person) − staffOnSite` (reception 0.5, theatre 0.6, dance 0.5, banquet 1.2 m²/person).
2. **Hydraulic exit egress (SFPE / Green Guide model):** `effectiveWidth = widthMm/1000 − 0.30 m` (boundary layer), `flow = 1.3 persons/s per metre`, removing both any blocked exit and the **largest remaining exit** (loss-of-exit assumption), with `egressSeconds(N) = travelM / 1.0 + N / Σflow ≤ 150 s`.
3. **Venue licence maximum:** the licensed occupancy cap.

Real capacity is `min(areaLimit, licenceMax, egressCapacity)`, naming whichever limit binds. Live headcount (`Σ in − Σ out + staffOnSite`) warns at 90% and triggers a **hold entry ("one in, one out")** banner at 100%.

## What it looks like

The home centrepiece is a top-down architectural floor plan of the hall drawn to scale, with real-width perimeter exits, hydraulic flow labels, and live crowd dots (5 people per dot in live mode). Pressing **Run drill** removes the largest exit, streams the crowd toward the remaining doors with queues forming at narrow bottlenecks, and runs a clear-time stopwatch.

- **Lenses (keys 1–5):** Density, Egress time, Exit load, Headroom, Blocked exits.
- **View as (key V):** Event Manager (full floor plan) or Door Staff (focused clicker + live headcount).
- **Tools:** **Floor Plan**, **Clicker** (gate in/out + undo + offline queue), **Drill** (custom lost-exit drill + peak forecast), **Walk Exits** (warden blockage checklist), **Marshal's Board** (wall screen), and **Capacity Card** (printable sign).
- **Fallbacks:** Complete static SVG floor plan automatically used under `?nowebgl` or `prefers-reduced-motion`, plus an accessible **List** view (`L`).

## Prerequisites

- Microsoft Fabric workspace with the Fabric Apps workload enabled on a capacity
- Edit permission on the workspace
- Node.js 20+
- Optional: guest accounts if external fire wardens or venue stewards access the live board

## Run locally

Install workspace dependencies once at the repo root (`npm install`), then from `apps/exit-flow/`:

```bash
npm run dev          # Demo mode on http://localhost:5278 (deterministic seed + persona switcher)
npm run dev:fabric   # Local Fabric-backed Rayfin dev server
```

## Deploy to Fabric

```bash
npx rayfin up --workspace-id <workspace-id>
```

## Seed & admin setup

```bash
npm run seed:fabric -- --admin-email you@org.com
```

The first persona (`Event Manager`) is the admin role for hall setup and exit configuration. Assign additional admins in the `Person` table if needed.

## How it works

| Entity | Purpose | Row-level security (DAB) |
| --- | --- | --- |
| `Hall` | Venue room dimensions, use, licence, staff, RSVPs | Read all authenticated; create/update/delete `claims.sub.eq(item.ownerSub)` |
| `Exit` | Perimeter exit width, bearing, travel distance, `blockedBy` | Read all authenticated; create/update/delete `claims.sub.eq(item.ownerSub)` |
| `Tap` | Door count event (`in`/`out`, count, gate, tapper) | Read all authenticated; create/update/delete `claims.sub.eq(item.tapperSub)` |

All reads and writes go through `src/domain/store.ts` (`DataStore`) with pure calculation rules in `src/domain/rules.ts` and constants in `src/domain/config.ts`. Live screens poll every 5 seconds.

## Known limits

- DAB row-level policies enforce `ownerSub` on `Exit` and `tapperSub` on `Tap`. Allowing a Fire Warden (who is not the hall owner) to clear or flag `Exit.blockedBy` is enforced in domain functions (`canEditBlockage` in `src/domain/store.ts`); in a multi-warden Fabric deployment, pair this with a Rayfin User Data Function or owner-scoped warden assignment.
- Offline clicker queuing holds taps in browser memory while offline mode is toggled on and flushes when synced.
- Hydraulic egress calculations support operational planning and do not replace a certified fire-engineering assessment.

## Later

- Multi-gate Bluetooth clicker hardware input
- Exportable post-event attendance & dwell-time CSV
- Custom per-venue floor polygon editor

## Gallery

**Title:** 12 Days of Fabric Apps: Day 5.6 – Exit Flow

**Blurb:** Winter receptions fill quickly, and a licence number never proves a room can clear if one fire door is blocked. Exit Flow calculates real safe capacity from floor area, venue licence, and hydraulic exit flow, tracks live door counts across every gate, and runs an animated evacuation drill with the largest exit lost. Built for AI at Work on Microsoft Fabric, it gives event managers, door staff, and fire wardens one live view from setup to capacity card.

**Tags:** `Partner | 12 Days of Fabric Apps`

## License

MIT. See [LICENSE](LICENSE).
