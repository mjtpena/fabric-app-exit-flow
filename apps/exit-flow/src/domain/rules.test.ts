import { describe, expect, it } from 'vitest';

import type { Exit, Hall, Tap } from '../model';
import {
  computeAreaLimit,
  computeCapacity,
  computeEgressModel,
  computeExitFlow,
  computeHeadcount,
  computePeakForecast,
  formatSeconds,
} from './rules';

const baseHall: Hall = {
  id: 'hall-1',
  hallName: 'Harbour Winter Pavilion',
  areaM2: 310,
  use: 'reception',
  licenceMax: 240,
  staffOnSite: 14,
  rsvpYes: 280,
  startsAt: '2026-12-12T18:00:00.000Z',
  ownerSub: 'demo-manager',
  ownerName: 'Elena Vance',
};

const seededExits: Exit[] = [
  {
    id: 'ex-1',
    hallId: 'hall-1',
    ownerSub: 'demo-manager',
    label: 'Main Double Doors',
    widthMm: 1900,
    kind: 'double-door',
    bearing: 180,
    travelM: 14,
    blockedBy: null,
  },
  {
    id: 'ex-2',
    hallId: 'hall-1',
    ownerSub: 'demo-manager',
    label: 'East Foyer Door',
    widthMm: 720,
    kind: 'door',
    bearing: 90,
    travelM: 22,
    blockedBy: null,
  },
  {
    id: 'ex-3',
    hallId: 'hall-1',
    ownerSub: 'demo-manager',
    label: 'West Fire Door',
    widthMm: 800,
    kind: 'door',
    bearing: 270,
    travelM: 18,
    blockedBy: 'Stacked banquet chairs',
  },
  {
    id: 'ex-4',
    hallId: 'hall-1',
    ownerSub: 'demo-manager',
    label: 'North Courtyard Door',
    widthMm: 680,
    kind: 'door',
    bearing: 0,
    travelM: 24,
    blockedBy: null,
  },
  {
    id: 'ex-5',
    hallId: 'hall-1',
    ownerSub: 'demo-manager',
    label: 'Mezzanine Stair',
    widthMm: 650,
    kind: 'stair',
    bearing: 45,
    travelM: 26,
    blockedBy: null,
  },
  {
    id: 'ex-6',
    hallId: 'hall-1',
    ownerSub: 'demo-manager',
    label: 'Stage Rear Exit',
    widthMm: 600,
    kind: 'door',
    bearing: 315,
    travelM: 24,
    blockedBy: null,
  },
];

describe('Rule 1: Area limit', () => {
  it('computes reception area limit minus staff', () => {
    expect(computeAreaLimit(baseHall)).toBe(606); // floor(310 / 0.5) - 14
  });

  it('respects banquet density and custom overrides', () => {
    expect(computeAreaLimit({ ...baseHall, use: 'banquet' })).toBe(244); // floor(310 / 1.2) - 14 = 258 - 14
    expect(computeAreaLimit(baseHall, { reception: 1.0 })).toBe(296);
  });

  it('floors at zero when staff exceeds floor capacity', () => {
    expect(computeAreaLimit({ areaM2: 10, use: 'banquet', staffOnSite: 20 })).toBe(0);
  });
});

describe('Rule 2: Hydraulic egress model', () => {
  it('subtracts 0.30m boundary layer and multiplies by 1.3 p/s/m', () => {
    const { effectiveWidthM, flowPps } = computeExitFlow(800);
    expect(effectiveWidthM).toBeCloseTo(0.5, 5);
    expect(flowPps).toBeCloseTo(0.65, 5);
  });

  it('floors effective width at 0 for exits narrower than 300mm', () => {
    expect(computeExitFlow(250)).toEqual({ effectiveWidthM: 0, flowPps: 0 });
  });

  it('removes the largest unblocked exit and any blocked exits', () => {
    const egress = computeEgressModel(seededExits);
    expect(egress.largestExitId).toBe('ex-1');
    expect(egress.blockedCount).toBe(1);
    expect(egress.remainingCount).toBe(4);
    expect(egress.totalFlowPps).toBeCloseTo(1.885, 3);
    expect(egress.egressCapacity).toBe(237);
  });

  it('raises egress capacity and reduces clear time when blockage is cleared', () => {
    const before = computeEgressModel(seededExits);
    const cleared = seededExits.map((e) => (e.id === 'ex-3' ? { ...e, blockedBy: null } : e));
    const after = computeEgressModel(cleared);
    expect(after.blockedCount).toBe(0);
    expect(after.egressCapacity).toBeGreaterThan(before.egressCapacity);
    expect(after.egressSecondsFor(190)).toBeLessThan(before.egressSecondsFor(190));
  });

  it('returns 0 capacity and infinite clear time if no remaining exits', () => {
    const onlyOne = [seededExits[0]];
    const egress = computeEgressModel(onlyOne);
    expect(egress.egressCapacity).toBe(0);
    expect(egress.egressSecondsFor(50)).toBe(Number.POSITIVE_INFINITY);
    expect(formatSeconds(egress.egressSecondsFor(50))).toBe('∞');
  });
});

describe('Rule 3: Capacity & limiting factor', () => {
  it('AC1: names egress as the binding limit for the seeded hall while blocked', () => {
    const cap = computeCapacity(baseHall, seededExits);
    expect(cap.areaLimit).toBe(606);
    expect(cap.licenceMax).toBe(240);
    expect(cap.egressCapacity).toBe(237);
    expect(cap.capacity).toBe(237);
    expect(cap.limitingFactor).toBe('egress');
  });

  it('switches limiting factor to licence once the blocked fire door is cleared', () => {
    const cleared = seededExits.map((e) => (e.id === 'ex-3' ? { ...e, blockedBy: null } : e));
    const cap = computeCapacity(baseHall, cleared);
    expect(cap.egressCapacity).toBeGreaterThan(240);
    expect(cap.capacity).toBe(240);
    expect(cap.limitingFactor).toBe('licence');
  });
});

describe('Rule 4: Live headcount & thresholds', () => {
  it('computes net taps plus staff and triggers warn at 90% and hold at 100%', () => {
    const taps: Pick<Tap, 'dir' | 'count'>[] = [
      { dir: 'in', count: 210 },
      { dir: 'out', count: 34 },
    ];
    const ok = computeHeadcount(taps, 14, 237);
    expect(ok.headcount).toBe(190);
    expect(ok.status).toBe('ok');
    expect(ok.holdEntry).toBe(false);

    const warn = computeHeadcount([{ dir: 'in', count: 205 }], 14, 237);
    expect(warn.headcount).toBe(219);
    expect(warn.status).toBe('warn');

    const hold = computeHeadcount([{ dir: 'in', count: 223 }], 14, 237);
    expect(hold.headcount).toBe(237);
    expect(hold.status).toBe('hold');
    expect(hold.holdEntry).toBe(true);
  });
});

describe('Rule 5: Peak forecast', () => {
  it('models expected arrivals minus 15% no-show and departures after 3h', () => {
    const forecast = computePeakForecast(baseHall, 237);
    expect(forecast.expectedArrivals).toBe(238); // round(280 * 0.85)
    expect(forecast.peakHeadcount).toBeGreaterThan(237);
    expect(forecast.overCapacityBy).toBeGreaterThan(0);
    const lastPoint = forecast.points[forecast.points.length - 1];
    expect(lastPoint.projected).toBeLessThan(forecast.peakHeadcount);
  });
});
