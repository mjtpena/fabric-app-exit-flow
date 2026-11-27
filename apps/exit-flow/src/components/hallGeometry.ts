import type { CapacityBreakdown, ExitFlowMetric } from '../domain/rules';
import { LIVE_DOT_PEOPLE, SMALL_ROOM_DRILL_THRESHOLD } from '../domain/config';
import type { Hall } from '../model';

export type StageLens = 'density' | 'egress' | 'load' | 'headroom' | 'blocked';

export interface HallRect {
  x: number;
  y: number;
  w: number;
  h: number;
  widthM: number;
  depthM: number;
  pxPerM: number;
}

export interface PositionedExit {
  metric: ExitFlowMetric;
  /** Centre of the exit opening on the hall perimeter (logical 800x540 space). */
  x: number;
  y: number;
  /** Unit outward normal vector. */
  nx: number;
  ny: number;
  /** Tangent vector along the wall. */
  tx: number;
  ty: number;
  /** Gap width in logical pixels (proportional to real widthMm). */
  gapPx: number;
  /** Label anchor outside the wall. */
  labelX: number;
  labelY: number;
  labelAlign: 'left' | 'right' | 'center';
}

export interface CrowdDot {
  id: number;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  targetExitId: string | null;
  exited: boolean;
  /** Normalized queue position (0 = at door, 1 = back of queue). */
  queueOrder: number;
}

export const STAGE_W = 800;
export const STAGE_H = 540;

function mulberry32(seedNum: number): () => number {
  let a = seedNum >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Compute scaled hall rectangle in logical 800×540 coordinates. */
export function computeHallRect(hall: Pick<Hall, 'areaM2' | 'use'>): HallRect {
  const aspect = hall.use === 'theatre' ? 1.32 : hall.use === 'banquet' ? 1.52 : 1.44;
  const depthM = Math.sqrt(Math.max(40, hall.areaM2) / aspect);
  const widthM = depthM * aspect;

  const maxW = 470;
  const maxH = 310;
  const pxPerM = Math.min(maxW / widthM, maxH / depthM);
  const w = widthM * pxPerM;
  const h = depthM * pxPerM;
  const x = (STAGE_W - w) / 2;
  const y = (STAGE_H - h) / 2 - 6;

  return { x, y, w, h, widthM, depthM, pxPerM };
}

/** Map bearing (0=N, 90=E, 180=S, 270=W) onto the exact hall perimeter rectangle. */
export function positionExits(rect: HallRect, capacity: CapacityBreakdown): PositionedExit[] {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const halfW = rect.w / 2;
  const halfH = rect.h / 2;

  return capacity.egress.exits.map((metric) => {
    const rad = ((metric.exit.bearing - 90) * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);

    // Ray-box intersection from centre
    const txBound = Math.abs(dx) > 1e-6 ? halfW / Math.abs(dx) : Number.POSITIVE_INFINITY;
    const tyBound = Math.abs(dy) > 1e-6 ? halfH / Math.abs(dy) : Number.POSITIVE_INFINITY;
    const t = Math.min(txBound, tyBound);

    let x = cx + dx * t;
    let y = cy + dy * t;
    let nx = 0;
    let ny = 0;
    let tx = 1;
    let ty = 0;

    if (txBound < tyBound) {
      // Hit East or West wall
      nx = dx >= 0 ? 1 : -1;
      ny = 0;
      tx = 0;
      ty = 1;
      y = Math.max(rect.y + 34, Math.min(rect.y + rect.h - 34, y));
    } else {
      // Hit North or South wall
      nx = 0;
      ny = dy >= 0 ? 1 : -1;
      tx = 1;
      ty = 0;
      x = Math.max(rect.x + 42, Math.min(rect.x + rect.w - 42, x));
    }

    // Real-width gap scaled to architectural plan (min 14px so narrow doors stay legible)
    const gapPx = Math.max(14, Math.min(68, (metric.exit.widthMm / 1000) * rect.pxPerM * 1.45));
    const offset = 28;
    const labelX = x + nx * offset;
    const labelY = y + ny * (ny !== 0 ? 28 : 0);
    const labelAlign: 'left' | 'right' | 'center' =
      nx > 0.5 ? 'left' : nx < -0.5 ? 'right' : 'center';

    return { metric, x, y, nx, ny, tx, ty, gapPx, labelX, labelY, labelAlign };
  });
}

export function peoplePerDot(headcount: number, drillActive: boolean): number {
  if (drillActive && headcount <= SMALL_ROOM_DRILL_THRESHOLD) return 1;
  return LIVE_DOT_PEOPLE;
}

/** Deterministic crowd dots inside the hall floor. */
export function generateCrowdDots(
  hallId: string,
  rect: HallRect,
  headcount: number,
  exits: PositionedExit[],
  drillActive: boolean,
): CrowdDot[] {
  const unit = peoplePerDot(headcount, drillActive);
  const count = Math.min(260, Math.max(0, Math.round(headcount / unit)));
  const rng = mulberry32(hashString(hallId) ^ (drillActive ? 0x9e3779b9 : 0x517cc1b7));

  const pad = 18;
  const activeExits = exits.filter((e) => !e.metric.blocked && !e.metric.lostInDrill);

  // Subtle social clusters (stage/bar/floor) for natural reception look
  const centers = [
    { x: rect.x + rect.w * 0.28, y: rect.y + rect.h * 0.36 },
    { x: rect.x + rect.w * 0.68, y: rect.y + rect.h * 0.42 },
    { x: rect.x + rect.w * 0.5, y: rect.y + rect.h * 0.72 },
  ];

  const dots: CrowdDot[] = [];
  for (let i = 0; i < count; i++) {
    let x: number;
    let y: number;
    if (rng() < 0.6) {
      const c = centers[Math.floor(rng() * centers.length)];
      const angle = rng() * Math.PI * 2;
      const radius = Math.sqrt(rng()) * Math.min(rect.w, rect.h) * 0.32;
      x = c.x + Math.cos(angle) * radius;
      y = c.y + Math.sin(angle) * radius;
    } else {
      x = rect.x + pad + rng() * (rect.w - pad * 2);
      y = rect.y + pad + rng() * (rect.h - pad * 2);
    }
    x = Math.max(rect.x + pad, Math.min(rect.x + rect.w - pad, x));
    y = Math.max(rect.y + pad, Math.min(rect.y + rect.h - pad, y));

    // Assign nearest active exit weighted by flowShare so queues form realistically
    let targetExitId: string | null = null;
    if (activeExits.length > 0) {
      let bestScore = Number.POSITIVE_INFINITY;
      for (const ex of activeExits) {
        const dist = Math.hypot(ex.x - x, ex.y - y);
        const weight = 0.65 + ex.metric.flowShare * 1.4;
        const score = dist / weight;
        if (score < bestScore) {
          bestScore = score;
          targetExitId = ex.metric.exit.id;
        }
      }
    }

    dots.push({
      id: i,
      x,
      y,
      homeX: x,
      homeY: y,
      targetExitId,
      exited: false,
      queueOrder: rng(),
    });
  }

  return dots;
}

/**
 * Compute deterministic dot positions at `elapsedSec` of an evacuation drill
 * (used by both the Canvas animation loop and the static SVG drill preview).
 */
export function evaluateDrillFrame(
  dots: CrowdDot[],
  exits: PositionedExit[],
  elapsedSec: number,
  clearTimeSec: number,
): { dots: CrowdDot[]; remaining: number; exited: number } {
  if (elapsedSec <= 0 || !Number.isFinite(clearTimeSec) || clearTimeSec <= 0) {
    return { dots, remaining: dots.length, exited: 0 };
  }

  const exitMap = new Map(exits.map((e) => [e.metric.exit.id, e]));
  const progress = Math.min(1, elapsedSec / clearTimeSec);
  let exitedCount = 0;

  // Group by target exit to form realistic queues in front of narrow doors
  const byExit = new Map<string, CrowdDot[]>();
  for (const d of dots) {
    if (!d.targetExitId) continue;
    const list = byExit.get(d.targetExitId) ?? [];
    list.push(d);
    byExit.set(d.targetExitId, list);
  }

  const rankMap = new Map<number, { idx: number; total: number }>();
  for (const [exitId, group] of byExit) {
    const ex = exitMap.get(exitId);
    if (!ex) continue;
    group.sort((a, b) => Math.hypot(a.homeX - ex.x, a.homeY - ex.y) - Math.hypot(b.homeX - ex.x, b.homeY - ex.y));
    group.forEach((d, idx) => rankMap.set(d.id, { idx, total: group.length }));
  }

  const nextDots = dots.map((d) => {
    if (!d.targetExitId) return d;
    const ex = exitMap.get(d.targetExitId);
    if (!ex) return d;
    const rank = rankMap.get(d.id) ?? { idx: 0, total: 1 };
    const exitTimeFrac = (rank.idx + 1) / (rank.total + 1);

    // Narrower exits (bottlenecks) clear slower, creating a visible queue bulge
    const bottleneckFactor = ex.metric.isBottleneck ? 1.12 : 0.94;
    const effectiveClear = Math.min(1, exitTimeFrac * bottleneckFactor);

    if (progress >= effectiveClear) {
      exitedCount++;
      return { ...d, x: ex.x + ex.nx * 14, y: ex.y + ex.ny * 14, exited: true };
    }

    // Move smoothly toward a queue position just inside the exit opening
    const moveT = Math.min(1, progress / Math.max(0.18, effectiveClear * 0.72));
    const eased = 1 - Math.pow(1 - moveT, 2);
    const queueDepth = (1 - progress / Math.max(0.05, effectiveClear)) * Math.min(64, rank.total * 1.9);
    const spread = ((d.id % 5) - 2) * 5.2;
    const qx = ex.x - ex.nx * (14 + queueDepth) + ex.tx * spread;
    const qy = ex.y - ex.ny * (14 + queueDepth) + ex.ty * spread;

    return {
      ...d,
      x: d.homeX + (qx - d.homeX) * eased,
      y: d.homeY + (qy - d.homeY) * eased,
      exited: false,
    };
  });

  return { dots: nextDots, remaining: dots.length - exitedCount, exited: exitedCount };
}
