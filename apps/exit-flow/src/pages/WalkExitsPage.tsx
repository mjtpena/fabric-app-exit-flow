import { useState } from 'react';
import { CheckCircle2, DoorClosed, Plus, ShieldAlert } from 'lucide-react';

import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  Card,
  DataState,
  Dialog,
  ErrorPanel,
  Field,
  FilterSelect,
  InlineError,
  Input,
  PageHeader,
  Select,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Toast,
  Tr,
} from '@x10/shared/ui';

import { useVenueData } from '../components/useVenueData';
import { formatSeconds } from '../domain/rules';
import { canEditBlockage, createExit, setExitBlockage } from '../domain/store';
import type { Exit, ExitKind, Schema } from '../model';

export function WalkExitsPage() {
  const { store } = useApp<Schema>();
  const { state, snapshot, bundle, actor, selectedHallId, setSelectedHallId, reload } = useVenueData(5000);

  const [blockTarget, setBlockTarget] = useState<Exit | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newWidth, setNewWidth] = useState('900');
  const [newKind, setNewKind] = useState<ExitKind>('door');
  const [newBearing, setNewBearing] = useState('135');
  const [newTravel, setNewTravel] = useState('18');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  if (state.error) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <ErrorPanel error={state.error} onRetry={reload} />
      </div>
    );
  }

  if (!bundle || !snapshot) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <DataState state={state} isEmpty={(d) => d.halls.length === 0}>
          {() => <div />}
        </DataState>
      </div>
    );
  }

  const { hall, capacity, headcount } = bundle;
  const clearTimeSec = capacity.egress.egressSecondsFor(headcount.headcount);

  const handleClearBlockage = async (exit: Exit) => {
    setError(null);
    setBusy(true);
    try {
      await setExitBlockage(store, exit.id, null, actor);
      await reload();
      setToast(`Cleared blockage on ${exit.label}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not clear blockage.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBlockage = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!blockTarget) return;
    setError(null);
    setBusy(true);
    try {
      await setExitBlockage(store, blockTarget.id, blockReason.trim() || 'Obstructed', actor);
      await reload();
      setToast(`Marked ${blockTarget.label} as blocked`);
      setBlockTarget(null);
      setBlockReason('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not mark exit blocked.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddExit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await createExit(
        store,
        {
          hallId: hall.id,
          label: newLabel,
          widthMm: Number(newWidth),
          kind: newKind,
          bearing: Number(newBearing),
          travelM: Number(newTravel),
        },
        actor,
      );
      await reload();
      setToast(`Added exit ${newLabel}`);
      setAddOpen(false);
      setNewLabel('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add exit.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <PageHeader
        title="Walk the Exits"
        subtitle={`${hall.hallName} · Fire Warden perimeter check and blockage log`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {snapshot.halls.length > 1 && (
              <FilterSelect
                label="Hall"
                value={selectedHallId}
                onChange={setSelectedHallId}
                options={snapshot.halls.map((h) => ({ value: h.id, label: h.hallName }))}
              />
            )}
            {actor.isAdmin && (
              <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setAddOpen(true)}>
                Add exit
              </Button>
            )}
          </div>
        }
      />

      <StatStrip columns={4}>
        <Stat
          label="Blocked exits"
          value={capacity.egress.blockedCount}
          hint={`of ${capacity.egress.exits.length} perimeter exits`}
          tone={capacity.egress.blockedCount > 0 ? 'bad' : 'ok'}
        />
        <Stat
          label="Egress capacity"
          value={<span data-testid="walk-egress-capacity">{capacity.egressCapacity}</span>}
          hint={`Real capacity: ${capacity.capacity} (${capacity.limitingLabel})`}
          tone={capacity.limitingFactor === 'egress' ? 'warn' : 'ok'}
        />
        <Stat
          label="Drill clear time"
          value={<span data-testid="walk-clear-time">{formatSeconds(clearTimeSec)}</span>}
          hint={`At live count (${headcount.headcount})`}
        />
        <Stat
          label="Active flow"
          value={`${capacity.egress.totalFlowPps.toFixed(2)} p/s`}
          hint="Largest exit excluded"
        />
      </StatStrip>

      {error && <InlineError error={error} />}

      <Card className="p-0 overflow-hidden">
        <TableWrap label="Perimeter exit inspection list">
          <Table>
            <thead>
              <Tr>
                <Th>Exit</Th>
                <Th>Kind</Th>
                <Th numeric>Width</Th>
                <Th numeric>Flow (p/s)</Th>
                <Th>Inspection status</Th>
                <Th>Warden action</Th>
              </Tr>
            </thead>
            <tbody>
              {capacity.egress.exits.map((m) => {
                const editable = canEditBlockage(actor, m.exit);
                return (
                  <Tr key={m.exit.id} data-testid={`exit-row-${m.exit.id}`}>
                    <Td className="font-medium text-fg">
                      <div className="flex items-center gap-2">
                        <DoorClosed className="size-4 text-muted" />
                        <span>{m.exit.label}</span>
                      </div>
                    </Td>
                    <Td muted>{m.exit.kind}</Td>
                    <Td numeric>{m.exit.widthMm} mm</Td>
                    <Td numeric>{m.flowPps.toFixed(2)}</Td>
                    <Td>
                      {m.blocked ? (
                        <Badge tone="bad">Blocked: {m.exit.blockedBy}</Badge>
                      ) : m.lostInDrill ? (
                        <Badge tone="warn">Clear (largest — drill loss)</Badge>
                      ) : (
                        <Badge tone="ok">Clear &amp; unlocked</Badge>
                      )}
                    </Td>
                    <Td>
                      {m.blocked ? (
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={busy || !editable}
                          icon={<CheckCircle2 className="size-3.5" />}
                          onClick={() => handleClearBlockage(m.exit)}
                          data-testid="clear-blockage-btn"
                        >
                          Clear blockage
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy || !editable}
                          icon={<ShieldAlert className="size-3.5" />}
                          onClick={() => {
                            setBlockTarget(m.exit);
                            setBlockReason('');
                          }}
                        >
                          Flag blocked
                        </Button>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </TableWrap>
      </Card>

      <Dialog
        open={Boolean(blockTarget)}
        onClose={() => setBlockTarget(null)}
        title={`Flag ${blockTarget?.label ?? 'exit'} as blocked`}
      >
        <form onSubmit={handleSaveBlockage} className="space-y-4">
          <Field label="Obstruction / reason" htmlFor="block-reason" required>
            <Input
              id="block-reason"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="e.g. Stacked banquet chairs, delivery trolley"
              maxLength={60}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setBlockTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" busy={busy}>
              Mark blocked
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} title="Add perimeter exit">
        <form onSubmit={handleAddExit} className="space-y-4">
          <Field label="Exit label" htmlFor="exit-label" required>
            <Input
              id="exit-label"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g. South Terrace Door"
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Clear width (mm)" htmlFor="exit-width" required>
              <Input
                id="exit-width"
                type="number"
                min={400}
                max={6000}
                value={newWidth}
                onChange={(e) => setNewWidth(e.target.value)}
                required
              />
            </Field>
            <Field label="Kind" htmlFor="exit-kind">
              <Select id="exit-kind" value={newKind} onChange={(e) => setNewKind(e.target.value as ExitKind)}>
                <option value="door">Single door</option>
                <option value="double-door">Double door</option>
                <option value="roller">Roller shutter</option>
                <option value="stair">Stair</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Perimeter bearing (°)" htmlFor="exit-bearing" hint="0=N, 90=E, 180=S, 270=W">
              <Input
                id="exit-bearing"
                type="number"
                min={0}
                max={359}
                value={newBearing}
                onChange={(e) => setNewBearing(e.target.value)}
                required
              />
            </Field>
            <Field label="Avg travel distance (m)" htmlFor="exit-travel">
              <Input
                id="exit-travel"
                type="number"
                min={4}
                max={80}
                value={newTravel}
                onChange={(e) => setNewTravel(e.target.value)}
                required
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" busy={busy}>
              Save exit
            </Button>
          </div>
        </form>
      </Dialog>

      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
    </div>
  );
}
