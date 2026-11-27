import type { Exit, Hall, HallUse, Tap } from '../model';
import {
  ARRIVAL_MEAN_MIN,
  ARRIVAL_SD_MIN,
  BOUNDARY_LAYER_M,
  DEPARTURE_DURATION_MIN,
  DEPARTURE_START_MIN,
  FLOW_RATE_PER_M,
  HOLD_RATIO,
  M2_PER_PERSON,
  NO_SHOW,
  TARGET_EVAC_SEC,
  WALK_MS,
  WARN_RATIO,
} from './config';

export type LimitingFactor = 'area' | 'licence' | 'egress';
export type OccupancyStatus = 'ok' | 'warn' | 'hold';

export interface ExitFlowMetric {
  exit: Exit;
  effectiveWidthM: number;
  flowPps: number;
  blocked: boolean;
  lostInDrill: boolean;
  /** Share of evacuation flow (0..1) when active and not lost. */
  flowShare: number;
  /** True when this is the narrowest active exit carrying load (bottleneck). */
  isBottleneck: boolean;
}

export interface EgressSummary {
  exits: ExitFlowMetric[];
  largestExitId: string | null;
  blockedCount: number;
  remainingCount: number;
  totalFlowPps: number;
  avgTravelM: number;
  egressCapacity: number;
  egressSecondsFor: (headcount: number) => number;
}

export interface CapacityBreakdown {
  areaLimit: number;
  licenceMax: number;
  egressCapacity: number;
  capacity: number;
  limitingFactor: LimitingFactor;
  limitingLabel: string;
  egress: EgressSummary;
}

export interface HeadcountSummary {
  totalIn: number;
  totalOut: number;
  guestsOnFloor: number;
  staffOnSite: number;
  headcount: number;
  capacity: number;
  headroom: number;
  ratio: number;
  status: OccupancyStatus;
  holdEntry: boolean;
}

export interface ForecastPoint {
  minuteOffset: number;
  label: string;
  projected: number;
  capacity: number;
}

export interface PeakForecast {
  expectedArrivals: number;
  peakHeadcount: number;
  peakMinuteOffset: number;
  overCapacityBy: number;
  points: ForecastPoint[];
}

/** Rule 1: Area limit = floor(areaM2 / m2PerPerson) - staffOnSite, floored at 0. */
export function computeAreaLimit(
  hall: Pick<Hall, 'areaM2' | 'use' | 'staffOnSite'>,
  m2Override?: Partial<Record<HallUse, number>>,
): number {
  const density = m2Override?.[hall.use] ?? M2_PER_PERSON[hall.use];
  if (density <= 0 || hall.areaM2 <= 0) return 0;
  return Math.max(0, Math.floor(hall.areaM2 / density) - Math.max(0, hall.staffOnSite));
}

/** Hydraulic effective width and flow for a single exit. */
export function computeExitFlow(widthMm: number): { effectiveWidthM: number; flowPps: number } {
  const effectiveWidthM = Math.max(0, widthMm / 1000 - BOUNDARY_LAYER_M);
  const flowPps = effectiveWidthM * FLOW_RATE_PER_M;
  return { effectiveWidthM, flowPps };
}

/**
 * Rule 2: Hydraulic egress model with loss-of-largest-exit assumption.
 * Removes any exit with `blockedBy` and the single largest remaining exit (or an explicit `overrideLostExitId`).
 */
export function computeEgressModel(
  exits: Exit[],
  overrideLostExitId?: string | null,
): EgressSummary {
  const base = exits.map((exit) => {
    const { effectiveWidthM, flowPps } = computeExitFlow(exit.widthMm);
    const blocked = Boolean(exit.blockedBy && exit.blockedBy.trim().length > 0);
    return { exit, effectiveWidthM, flowPps, blocked };
  });

  const unblocked = base.filter((e) => !e.blocked);

  let largestExitId: string | null = null;
  if (overrideLostExitId !== undefined) {
    largestExitId = overrideLostExitId;
  } else if (unblocked.length > 0) {
    const sorted = [...unblocked].sort((a, b) => {
      if (b.flowPps !== a.flowPps) return b.flowPps - a.flowPps;
      if (b.exit.widthMm !== a.exit.widthMm) return b.exit.widthMm - a.exit.widthMm;
      return a.exit.id.localeCompare(b.exit.id);
    });
    largestExitId = sorted[0].exit.id;
  }

  const remaining = unblocked.filter((e) => e.exit.id !== largestExitId);
  const totalFlowPps = remaining.reduce((sum, e) => sum + e.flowPps, 0);
  const avgTravelM =
    remaining.length > 0
      ? remaining.reduce((sum, e) => sum + e.exit.travelM, 0) / remaining.length
      : 0;

  // Bottleneck: among remaining exits with positive flow, the narrowest one (lowest flowPps)
  const positiveRemaining = remaining.filter((e) => e.flowPps > 0);
  const minRemainingFlow =
    positiveRemaining.length > 0
      ? Math.min(...positiveRemaining.map((e) => e.flowPps))
      : -1;

  const metrics: ExitFlowMetric[] = base.map((item) => {
    const lostInDrill = !item.blocked && item.exit.id === largestExitId;
    const active = !item.blocked && !lostInDrill;
    const flowShare = active && totalFlowPps > 0 ? item.flowPps / totalFlowPps : 0;
    const isBottleneck =
      active &&
      item.flowPps > 0 &&
      positiveRemaining.length > 1 &&
      Math.abs(item.flowPps - minRemainingFlow) < 1e-6;
    return {
      ...item,
      lostInDrill,
      flowShare,
      isBottleneck,
    };
  });

  const egressSecondsFor = (headcount: number): number => {
    if (headcount <= 0) return 0;
    if (totalFlowPps <= 0) return Number.POSITIVE_INFINITY;
    return avgTravelM / WALK_MS + headcount / totalFlowPps;
  };

  const availableQueueTime = TARGET_EVAC_SEC - avgTravelM / WALK_MS;
  const egressCapacity =
    totalFlowPps <= 0 || availableQueueTime <= 0
      ? 0
      : Math.max(0, Math.floor(availableQueueTime * totalFlowPps));

  return {
    exits: metrics,
    largestExitId,
    blockedCount: base.filter((e) => e.blocked).length,
    remainingCount: remaining.length,
    totalFlowPps,
    avgTravelM,
    egressCapacity,
    egressSecondsFor,
  };
}

/** Rule 3: Real capacity = min(areaLimit, licenceMax, egressCapacity) with limiting factor named. */
export function computeCapacity(
  hall: Pick<Hall, 'areaM2' | 'use' | 'licenceMax' | 'staffOnSite'>,
  exits: Exit[],
  m2Override?: Partial<Record<HallUse, number>>,
): CapacityBreakdown {
  const areaLimit = computeAreaLimit(hall, m2Override);
  const licenceMax = Math.max(0, hall.licenceMax);
  const egress = computeEgressModel(exits);
  const egressCapacity = egress.egressCapacity;

  const candidates: Array<{ factor: LimitingFactor; label: string; value: number }> = [
    { factor: 'egress', label: 'Exit egress', value: egressCapacity },
    { factor: 'licence', label: 'Venue licence', value: licenceMax },
    { factor: 'area', label: 'Floor area', value: areaLimit },
  ];

  // Tie-break order: egress -> licence -> area (most safety-critical first)
  let winner = candidates[0];
  for (const c of candidates.slice(1)) {
    if (c.value < winner.value) winner = c;
  }

  return {
    areaLimit,
    licenceMax,
    egressCapacity,
    capacity: winner.value,
    limitingFactor: winner.factor,
    limitingLabel: winner.label,
    egress,
  };
}

/** Rule 4: Live headcount = Σ in − Σ out + staffOnSite, warn at 90%, hold entry at 100%. */
export function computeHeadcount(
  taps: Pick<Tap, 'dir' | 'count'>[],
  staffOnSite: number,
  capacity: number,
): HeadcountSummary {
  let totalIn = 0;
  let totalOut = 0;
  for (const t of taps) {
    if (t.dir === 'in') totalIn += t.count;
    else totalOut += t.count;
  }
  const guestsOnFloor = Math.max(0, totalIn - totalOut);
  const staff = Math.max(0, staffOnSite);
  const headcount = guestsOnFloor + staff;
  const ratio = capacity > 0 ? headcount / capacity : headcount > 0 ? 1 : 0;
  const status: OccupancyStatus =
    ratio >= HOLD_RATIO ? 'hold' : ratio >= WARN_RATIO ? 'warn' : 'ok';

  return {
    totalIn,
    totalOut,
    guestsOnFloor,
    staffOnSite: staff,
    headcount,
    capacity,
    headroom: capacity - headcount,
    ratio,
    status,
    holdEntry: status === 'hold',
  };
}

/** Standard normal CDF approximation (Abramowitz & Stegun 7.1.26). */
function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

function formatOffsetLabel(minuteOffset: number): string {
  if (minuteOffset === 0) return 'Start';
  const sign = minuteOffset < 0 ? '-' : '+';
  const abs = Math.abs(minuteOffset);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${sign}${m}m`;
  if (m === 0) return `${sign}${h}h`;
  return `${sign}${h}h${String(m).padStart(2, '0')}`;
}

/**
 * Rule 5: Peak forecast.
 * Arrivals = rsvpYes * (1 - NO_SHOW) spread as N(mean=40m, sd=25m) minus departures after 3 h.
 */
export function computePeakForecast(
  hall: Pick<Hall, 'rsvpYes' | 'staffOnSite'>,
  capacity: number,
): PeakForecast {
  const expectedArrivals = Math.round(Math.max(0, hall.rsvpYes) * (1 - NO_SHOW));
  const staff = Math.max(0, hall.staffOnSite);
  const points: ForecastPoint[] = [];

  let peakHeadcount = staff;
  let peakMinuteOffset = 0;

  for (let m = -30; m <= 270; m += 15) {
    const arrivedFraction = normalCdf((m - ARRIVAL_MEAN_MIN) / ARRIVAL_SD_MIN);
    const departedFraction =
      m <= DEPARTURE_START_MIN
        ? 0
        : Math.min(1, (m - DEPARTURE_START_MIN) / DEPARTURE_DURATION_MIN);
    const guests = Math.max(0, Math.round(expectedArrivals * (arrivedFraction - departedFraction)));
    const projected = guests + staff;
    if (projected > peakHeadcount) {
      peakHeadcount = projected;
      peakMinuteOffset = m;
    }
    points.push({
      minuteOffset: m,
      label: formatOffsetLabel(m),
      projected,
      capacity,
    });
  }

  return {
    expectedArrivals,
    peakHeadcount,
    peakMinuteOffset,
    overCapacityBy: peakHeadcount - capacity,
    points,
  };
}

export function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec)) return '∞';
  const rounded = Math.round(sec);
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}
