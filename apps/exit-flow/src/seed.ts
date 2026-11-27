import type { DataStore } from '@x10/shared/data';
import type { SeedContext } from '@x10/shared/runtime';

import type { Schema } from './model';

/** Deterministic PRNG (Mulberry32) so seed data is reproducible across runs and screenshots. */
function mulberry32(seedNum: number): () => number {
  let a = seedNum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function seed(store: DataStore<Schema>, ctx: SeedContext): Promise<void> {
  const adminPersona = ctx.personas[0];
  const doorPersona = ctx.personas[1] ?? adminPersona;
  const ownerSub = adminPersona.sub;
  const ownerName = adminPersona.name;

  const halls = store.repo('Hall');
  const exits = store.repo('Exit');
  const taps = store.repo('Tap');

  const tonightStart = new Date(ctx.now.getTime() - 2 * 60 * 60 * 1000);
  const nextWeekStart = new Date(ctx.now.getTime() + 7 * 24 * 60 * 60 * 1000);

  // 1. Tonight's hall: Harbour Winter Pavilion
  const tonightHall = await halls.create({
    hallName: 'Harbour Winter Pavilion',
    areaM2: 310,
    use: 'reception',
    licenceMax: 240,
    staffOnSite: 14,
    rsvpYes: 280,
    startsAt: tonightStart.toISOString(),
    ownerSub,
    ownerName,
  });

  const tonightExits = [
    {
      label: 'Main Double Doors',
      widthMm: 1900,
      kind: 'double-door' as const,
      bearing: 180,
      travelM: 14,
      blockedBy: null,
    },
    {
      label: 'East Foyer Door',
      widthMm: 720,
      kind: 'door' as const,
      bearing: 90,
      travelM: 22,
      blockedBy: null,
    },
    {
      label: 'West Fire Door',
      widthMm: 800,
      kind: 'door' as const,
      bearing: 270,
      travelM: 18,
      blockedBy: 'Stacked banquet chairs',
    },
    {
      label: 'North Courtyard Door',
      widthMm: 680,
      kind: 'door' as const,
      bearing: 0,
      travelM: 24,
      blockedBy: null,
    },
    {
      label: 'Mezzanine Stair',
      widthMm: 650,
      kind: 'stair' as const,
      bearing: 45,
      travelM: 26,
      blockedBy: null,
    },
    {
      label: 'Stage Rear Exit',
      widthMm: 600,
      kind: 'door' as const,
      bearing: 315,
      travelM: 24,
      blockedBy: null,
    },
  ];

  for (const ex of tonightExits) {
    await exits.create({
      hallId: tonightHall.id,
      ownerSub,
      ...ex,
    });
  }

  // 231 deterministic taps over the first 2 h yielding 176 guests + 14 staff = 190 live headcount.
  // 203 "in" taps (total 205) and 28 "out" taps (total 29) -> net 176 guests.
  const rng = mulberry32(527801);
  const gates = ['Main Double', 'East Foyer', 'North Courtyard'];
  const totalTaps = 231;
  const outIndices = new Set<number>();
  while (outIndices.size < 28) {
    const idx = 95 + Math.floor(rng() * (totalTaps - 95));
    outIndices.add(idx);
  }

  for (let i = 0; i < totalTaps; i++) {
    const progress = i / totalTaps;
    const offsetMs = Math.round((progress * 118 + 1) * 60 * 1000);
    const at = new Date(tonightStart.getTime() + offsetMs).toISOString();
    const isOut = outIndices.has(i);
    const dir = isOut ? ('out' as const) : ('in' as const);
    let count = 1;
    if (!isOut && i === 24) count = 2;

    const gate = gates[Math.floor(rng() * gates.length)];
    const isManagerTap = i % 9 === 0;
    await taps.create({
      hallId: tonightHall.id,
      at,
      dir,
      count,
      gate,
      tapperSub: isManagerTap ? ownerSub : doorPersona.sub,
      tapperName: isManagerTap ? ownerName : doorPersona.name,
    });
  }

  // 2. Next week's hall: Solstice Glass Atrium
  const nextWeekHall = await halls.create({
    hallName: 'Solstice Glass Atrium',
    areaM2: 460,
    use: 'banquet',
    licenceMax: 320,
    staffOnSite: 22,
    rsvpYes: 290,
    startsAt: nextWeekStart.toISOString(),
    ownerSub,
    ownerName,
  });

  const nextWeekExits = [
    {
      label: 'Grand Atrium Doors',
      widthMm: 2200,
      kind: 'double-door' as const,
      bearing: 180,
      travelM: 16,
      blockedBy: null,
    },
    {
      label: 'Waterfront Patio',
      widthMm: 1100,
      kind: 'double-door' as const,
      bearing: 0,
      travelM: 18,
      blockedBy: null,
    },
    {
      label: 'East Gallery Door',
      widthMm: 1000,
      kind: 'door' as const,
      bearing: 90,
      travelM: 19,
      blockedBy: null,
    },
    {
      label: 'North Mezzanine Stair',
      widthMm: 950,
      kind: 'stair' as const,
      bearing: 45,
      travelM: 22,
      blockedBy: null,
    },
    {
      label: 'Service Roller Gate',
      widthMm: 1200,
      kind: 'roller' as const,
      bearing: 270,
      travelM: 20,
      blockedBy: null,
    },
  ];

  for (const ex of nextWeekExits) {
    await exits.create({
      hallId: nextWeekHall.id,
      ownerSub,
      ...ex,
    });
  }
}
