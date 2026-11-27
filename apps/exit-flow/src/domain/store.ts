import type { DataStore } from '@x10/shared/data';
import type { Person } from '@x10/shared/identity';

import { limits, type Exit, type ExitKind, type Hall, type HallUse, type Schema, type Tap, type TapDir } from '../model';
import {
  computeCapacity,
  computeHeadcount,
  computePeakForecast,
  type CapacityBreakdown,
  type HeadcountSummary,
  type PeakForecast,
} from './rules';

export class RuleError extends Error {
  readonly category = 'validation';
  constructor(message: string) {
    super(message);
    this.name = 'RuleError';
  }
}

export class PermissionError extends Error {
  readonly category = 'permission';
  constructor(message: string) {
    super(message);
    this.name = 'PermissionError';
  }
}

export interface Actor {
  sub: string;
  name: string;
  isAdmin?: boolean;
  role?: string;
}

export interface HallBundle {
  hall: Hall;
  exits: Exit[];
  taps: Tap[];
  capacity: CapacityBreakdown;
  headcount: HeadcountSummary;
  forecast: PeakForecast;
}

export interface VenueSnapshot {
  halls: Hall[];
  exits: Exit[];
  taps: Tap[];
}

export function actorFromPerson(me: Person, role?: string): Actor {
  return { sub: me.sub, name: me.displayName, isAdmin: me.isAdmin === true, role };
}

export function canEditBlockage(actor: Actor, exit: Exit): boolean {
  if (actor.isAdmin || exit.ownerSub === actor.sub) return true;
  const r = (actor.role ?? '').toLowerCase();
  return r.includes('warden') || r.includes('manager') || actor.sub === 'demo-warden';
}

export function canRecordTap(actor: Actor): boolean {
  const r = (actor.role ?? '').toLowerCase();
  if (r === 'viewer' || actor.sub === 'demo-viewer') return false;
  return true;
}

export async function listVenueSnapshot(store: DataStore<Schema>): Promise<VenueSnapshot> {
  const [halls, exits, taps] = await Promise.all([
    store.repo('Hall').list({ limit: 200 }),
    store.repo('Exit').list({ limit: 500 }),
    store.repo('Tap').list({ limit: 2000 }),
  ]);
  halls.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  exits.sort((a, b) => a.bearing - b.bearing || a.label.localeCompare(b.label));
  taps.sort((a, b) => b.at.localeCompare(a.at));
  return { halls, exits, taps };
}

export function buildHallBundle(snapshot: VenueSnapshot, hallId: string): HallBundle | null {
  const hall = snapshot.halls.find((h) => h.id === hallId) ?? snapshot.halls[0];
  if (!hall) return null;
  const exits = snapshot.exits.filter((e) => e.hallId === hall.id);
  const taps = snapshot.taps.filter((t) => t.hallId === hall.id);
  const capacity = computeCapacity(hall, exits);
  const headcount = computeHeadcount(taps, hall.staffOnSite, capacity.capacity);
  const forecast = computePeakForecast(hall, capacity.capacity);
  return { hall, exits, taps, capacity, headcount, forecast };
}

export async function createHall(
  store: DataStore<Schema>,
  input: {
    hallName: string;
    areaM2: number;
    use: HallUse;
    licenceMax: number;
    staffOnSite: number;
    rsvpYes: number;
    startsAt: string;
  },
  actor: Actor,
): Promise<Hall> {
  if (!actor.isAdmin) {
    throw new PermissionError('Only the Event Manager can add a venue hall.');
  }
  const hallName = input.hallName.trim();
  if (hallName.length < limits.hallName.min || hallName.length > limits.hallName.max) {
    throw new RuleError(`Hall name must be ${limits.hallName.min}–${limits.hallName.max} characters.`);
  }
  if (input.areaM2 <= 0) throw new RuleError('Floor area must be greater than zero.');
  if (input.licenceMax <= 0) throw new RuleError('Venue licence must be greater than zero.');
  return store.repo('Hall').create({
    hallName,
    areaM2: input.areaM2,
    use: input.use,
    licenceMax: Math.round(input.licenceMax),
    staffOnSite: Math.max(0, Math.round(input.staffOnSite)),
    rsvpYes: Math.max(0, Math.round(input.rsvpYes)),
    startsAt: input.startsAt,
    ownerSub: actor.sub,
    ownerName: actor.name,
  });
}

export async function createExit(
  store: DataStore<Schema>,
  input: {
    hallId: string;
    label: string;
    widthMm: number;
    kind: ExitKind;
    bearing: number;
    travelM: number;
    blockedBy?: string | null;
  },
  actor: Actor,
): Promise<Exit> {
  if (!actor.isAdmin) {
    throw new PermissionError('Only the Event Manager can add an exit.');
  }
  const label = input.label.trim();
  if (label.length < limits.exitLabel.min || label.length > limits.exitLabel.max) {
    throw new RuleError(`Exit label must be ${limits.exitLabel.min}–${limits.exitLabel.max} characters.`);
  }
  if (input.widthMm < 400 || input.widthMm > 6000) {
    throw new RuleError('Exit width must be between 400 mm and 6000 mm.');
  }
  if (input.travelM <= 0 || input.travelM > 120) {
    throw new RuleError('Average travel distance must be between 1 m and 120 m.');
  }
  const blockedBy = input.blockedBy?.trim() ? input.blockedBy.trim().slice(0, limits.blockedBy.max) : null;
  return store.repo('Exit').create({
    hallId: input.hallId,
    ownerSub: actor.sub,
    label,
    widthMm: Math.round(input.widthMm),
    kind: input.kind,
    bearing: ((Math.round(input.bearing) % 360) + 360) % 360,
    travelM: input.travelM,
    blockedBy,
  });
}

export async function setExitBlockage(
  store: DataStore<Schema>,
  exitId: string,
  blockedBy: string | null,
  actor: Actor,
): Promise<Exit> {
  const existing = await store.repo('Exit').get(exitId);
  if (!existing) throw new RuleError('Exit not found.');
  if (!canEditBlockage(actor, existing)) {
    throw new PermissionError('Only the Fire Warden or Event Manager can update exit blockages.');
  }
  const cleaned = blockedBy?.trim() ? blockedBy.trim() : null;
  if (cleaned && cleaned.length > limits.blockedBy.max) {
    throw new RuleError(`Blockage note must be at most ${limits.blockedBy.max} characters.`);
  }
  return store.repo('Exit').update(exitId, { blockedBy: cleaned });
}

export async function recordTap(
  store: DataStore<Schema>,
  input: {
    hallId: string;
    dir: TapDir;
    count: number;
    gate: string;
    at?: string;
  },
  actor: Actor,
): Promise<Tap> {
  if (!canRecordTap(actor)) {
    throw new PermissionError('Viewers cannot record door counts.');
  }
  const gate = input.gate.trim();
  if (!gate || gate.length > limits.gate.max) {
    throw new RuleError(`Gate label must be 1–${limits.gate.max} characters.`);
  }
  const count = Math.round(input.count);
  if (count < 1 || count > 50) {
    throw new RuleError('Tap count must be between 1 and 50.');
  }
  return store.repo('Tap').create({
    hallId: input.hallId,
    at: input.at ?? new Date().toISOString(),
    dir: input.dir,
    count,
    gate,
    tapperSub: actor.sub,
    tapperName: actor.name,
  });
}

export async function updateTapCount(
  store: DataStore<Schema>,
  tapId: string,
  count: number,
  actor: Actor,
): Promise<Tap> {
  const existing = await store.repo('Tap').get(tapId);
  if (!existing) throw new RuleError('Tap not found.');
  if (existing.tapperSub !== actor.sub) {
    throw new PermissionError('You can only edit door taps you recorded yourself.');
  }
  const rounded = Math.round(count);
  if (rounded < 1 || rounded > 50) {
    throw new RuleError('Tap count must be between 1 and 50.');
  }
  return store.repo('Tap').update(tapId, { count: rounded });
}

export async function deleteTap(
  store: DataStore<Schema>,
  tapId: string,
  actor: Actor,
): Promise<void> {
  const existing = await store.repo('Tap').get(tapId);
  if (!existing) throw new RuleError('Tap not found.');
  if (existing.tapperSub !== actor.sub) {
    throw new PermissionError('You can only undo or delete door taps you recorded yourself.');
  }
  await store.repo('Tap').remove(tapId);
}
