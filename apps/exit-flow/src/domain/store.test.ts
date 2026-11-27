import { describe, expect, it } from 'vitest';

import { FIXED_NOW, testStore } from '@x10/shared/test';

import { personas } from '../app.config';
import { defs, type Schema } from '../model';
import { seed } from '../seed';
import {
  buildHallBundle,
  deleteTap,
  listVenueSnapshot,
  PermissionError,
  recordTap,
  RuleError,
  setExitBlockage,
  updateTapCount,
  type Actor,
} from './store';

const manager: Actor = { sub: 'demo-manager', name: 'Elena Vance', isAdmin: true, role: 'Event Manager' };
const door: Actor = { sub: 'demo-door', name: 'Marcus Chen', isAdmin: false, role: 'Door Staff' };
const warden: Actor = { sub: 'demo-warden', name: 'Priya Nair', isAdmin: false, role: 'Fire Warden' };
const viewer: Actor = { sub: 'demo-viewer', name: 'Owen Brooks', isAdmin: false, role: 'Viewer' };

async function makeStore() {
  return testStore<Schema>(defs, { personas, fn: seed, now: FIXED_NOW });
}

describe('Exit Flow domain store & permissions', () => {
  it('seeds two halls, 6 exits on tonight hall (1 blocked), and 231 taps giving ~190 live headcount', async () => {
    const store = await makeStore();
    const snap = await listVenueSnapshot(store);
    expect(snap.halls).toHaveLength(2);
    const tonight = buildHallBundle(snap, snap.halls[0].id)!;
    expect(tonight.exits).toHaveLength(6);
    expect(tonight.capacity.egress.blockedCount).toBe(1);
    expect(tonight.taps).toHaveLength(231);
    expect(tonight.headcount.headcount).toBe(190);
    expect(tonight.capacity.capacity).toBe(237);
    expect(tonight.capacity.limitingFactor).toBe('egress');
  });

  it('AC2: Fire Warden can clear blockage, raising egress capacity and lowering clear time', async () => {
    const store = await makeStore();
    const snapBefore = await listVenueSnapshot(store);
    const before = buildHallBundle(snapBefore, snapBefore.halls[0].id)!;
    const blockedExit = before.exits.find((e) => e.blockedBy)!;
    const clearBefore = before.capacity.egress.egressSecondsFor(before.headcount.headcount);

    await setExitBlockage(store, blockedExit.id, null, warden);

    const snapAfter = await listVenueSnapshot(store);
    const after = buildHallBundle(snapAfter, snapAfter.halls[0].id)!;
    const clearAfter = after.capacity.egress.egressSecondsFor(after.headcount.headcount);

    expect(after.capacity.egress.egressCapacity).toBeGreaterThan(before.capacity.egress.egressCapacity);
    expect(clearAfter).toBeLessThan(clearBefore);
    expect(after.capacity.limitingFactor).toBe('licence');
  });

  it('blocks Door Staff and Viewer from changing exit blockages', async () => {
    const store = await makeStore();
    const snap = await listVenueSnapshot(store);
    const exit = snap.exits[0];
    await expect(setExitBlockage(store, exit.id, 'Pallets', door)).rejects.toThrow(PermissionError);
    await expect(setExitBlockage(store, exit.id, 'Pallets', viewer)).rejects.toThrow(PermissionError);
  });

  it('AC3: tap by another person can be read but not edited or deleted', async () => {
    const store = await makeStore();
    const snap = await listVenueSnapshot(store);
    const hallId = snap.halls[0].id;

    const tap = await recordTap(store, { hallId, dir: 'in', count: 3, gate: 'Main' }, door);
    // Manager can read it
    const fetched = await store.repo('Tap').get(tap.id);
    expect(fetched?.count).toBe(3);

    // Manager cannot edit or delete door staff's tap
    await expect(updateTapCount(store, tap.id, 5, manager)).rejects.toThrow(PermissionError);
    await expect(deleteTap(store, tap.id, manager)).rejects.toThrow(PermissionError);

    // Door staff CAN edit and delete their own tap
    const updated = await updateTapCount(store, tap.id, 4, door);
    expect(updated.count).toBe(4);
    await deleteTap(store, tap.id, door);
    expect(await store.repo('Tap').get(tap.id)).toBeNull();
  });

  it('rejects taps from Viewer and invalid tap counts', async () => {
    const store = await makeStore();
    const snap = await listVenueSnapshot(store);
    const hallId = snap.halls[0].id;
    await expect(recordTap(store, { hallId, dir: 'in', count: 1, gate: 'Main' }, viewer)).rejects.toThrow(
      PermissionError,
    );
    await expect(recordTap(store, { hallId, dir: 'in', count: 0, gate: 'Main' }, door)).rejects.toThrow(
      RuleError,
    );
  });
});
