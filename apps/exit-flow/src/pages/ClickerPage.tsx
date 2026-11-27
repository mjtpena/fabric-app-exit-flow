import { useState } from 'react';
import { Lock, Minus, Plus, RotateCcw, Trash2, Wifi, WifiOff } from 'lucide-react';

import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  Card,
  DataState,
  EmptyState,
  ErrorPanel,
  FilterSelect,
  InlineError,
  PageHeader,
  Section,
  Stat,
  StatStrip,
  Switch,
  Table,
  TableWrap,
  Td,
  Th,
  Toast,
  Tr,
} from '@x10/shared/ui';

import { HoldBanner } from '../components/HoldBanner';
import { useVenueData } from '../components/useVenueData';
import { canRecordTap, deleteTap, recordTap, updateTapCount } from '../domain/store';
import type { Schema, TapDir } from '../model';

interface QueuedTap {
  id: string;
  dir: TapDir;
  count: number;
  gate: string;
  at: string;
}

export function ClickerPage() {
  const { store } = useApp<Schema>();
  const { state, snapshot, bundle, actor, selectedHallId, setSelectedHallId, reload } = useVenueData(5000);

  const [selectedGate, setSelectedGate] = useState<string>('');
  const [offlineMode, setOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<QueuedTap[]>([]);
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

  const { hall, exits, taps, capacity, headcount } = bundle;
  const openGates = exits.filter((e) => !e.blockedBy).map((e) => e.label.slice(0, 20));
  const activeGate = selectedGate && openGates.includes(selectedGate) ? selectedGate : (openGates[0] ?? 'Main');
  const writable = canRecordTap(actor);

  const myLatestTap = taps.find((t) => t.tapperSub === actor.sub) ?? null;

  const submitTap = async (dir: TapDir, count: number) => {
    setError(null);
    if (offlineMode) {
      setOfflineQueue((q) => [
        ...q,
        { id: `q-${Date.now()}-${q.length}`, dir, count, gate: activeGate, at: new Date().toISOString() },
      ]);
      setToast(`Queued ${dir === 'in' ? '+' : '−'}${count} offline`);
      return;
    }
    setBusy(true);
    try {
      await recordTap(store, { hallId: hall.id, dir, count, gate: activeGate }, actor);
      await reload();
      setToast(`Recorded ${dir === 'in' ? '+' : '−'}${count} at ${activeGate}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to record tap.');
    } finally {
      setBusy(false);
    }
  };

  const flushQueue = async () => {
    if (offlineQueue.length === 0) return;
    setError(null);
    setBusy(true);
    try {
      for (const item of offlineQueue) {
        await recordTap(
          store,
          { hallId: hall.id, dir: item.dir, count: item.count, gate: item.gate, at: item.at },
          actor,
        );
      }
      const flushed = offlineQueue.length;
      setOfflineQueue([]);
      setOfflineMode(false);
      await reload();
      setToast(`Synced ${flushed} offline tap${flushed === 1 ? '' : 's'}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not flush offline queue.');
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async () => {
    if (!myLatestTap) return;
    setError(null);
    setBusy(true);
    try {
      await deleteTap(store, myLatestTap.id, actor);
      await reload();
      setToast('Undid your last tap');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not undo tap.');
    } finally {
      setBusy(false);
    }
  };

  const handleBumpTap = async (tapId: string, nextCount: number) => {
    setError(null);
    setBusy(true);
    try {
      await updateTapCount(store, tapId, nextCount, actor);
      await reload();
      setToast(`Updated tap count to ${nextCount}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update tap.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTap = async (tapId: string) => {
    setError(null);
    setBusy(true);
    try {
      await deleteTap(store, tapId, actor);
      await reload();
      setToast('Deleted tap');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete tap.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-16">
      <PageHeader
        title="Door Clicker"
        subtitle={`${hall.hallName} · count arrivals and departures per gate`}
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
            <div className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs">
              {offlineMode ? <WifiOff className="size-3.5 text-warn-text" /> : <Wifi className="size-3.5 text-ok-text" />}
              <span>Offline queue</span>
              <Switch label="Offline queue mode" checked={offlineMode} onChange={setOfflineMode} size="sm" />
            </div>
          </div>
        }
      />

      <HoldBanner headcount={headcount} />

      <StatStrip columns={4}>
        <Stat
          label="Live headcount"
          value={headcount.headcount}
          hint={`${headcount.guestsOnFloor} guests + ${headcount.staffOnSite} staff`}
          tone={headcount.status === 'hold' ? 'bad' : headcount.status === 'warn' ? 'warn' : 'ok'}
        />
        <Stat label="Safe capacity" value={capacity.capacity} hint={`Limited by ${capacity.limitingLabel}`} />
        <Stat label="Headroom" value={Math.max(0, headcount.headroom)} hint={`${Math.round(headcount.ratio * 100)}% full`} />
        <Stat label="Total taps" value={taps.length} hint={`${headcount.totalIn} in · ${headcount.totalOut} out`} />
      </StatStrip>

      {error && <InlineError error={error} />}

      {offlineQueue.length > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-warn-line bg-warn-soft p-4">
          <div className="text-sm text-warn-text">
            <strong>{offlineQueue.length}</strong> tap{offlineQueue.length === 1 ? '' : 's'} queued offline.
          </div>
          <Button size="sm" variant="primary" disabled={busy} onClick={flushQueue}>
            Sync queue now
          </Button>
        </Card>
      )}

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterSelect
            label="Active gate"
            value={activeGate}
            onChange={setSelectedGate}
            options={openGates.map((g) => ({ value: g, label: g }))}
          />
          <Button
            size="sm"
            variant="secondary"
            icon={<RotateCcw className="size-3.5" />}
            disabled={busy || !myLatestTap}
            onClick={handleUndo}
          >
            Undo my last tap
          </Button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Button
            size="lg"
            variant="primary"
            className="h-20 text-xl font-semibold"
            disabled={busy || !writable}
            onClick={() => submitTap('in', 1)}
            icon={<Plus className="size-6" />}
            data-testid="clicker-in-1"
          >
            IN +1
          </Button>
          <Button
            size="lg"
            variant="soft"
            className="h-20 text-xl font-semibold"
            disabled={busy || !writable}
            onClick={() => submitTap('in', 5)}
            icon={<Plus className="size-6" />}
            data-testid="clicker-in-5"
          >
            Group +5
          </Button>
          <Button
            size="lg"
            variant="secondary"
            className="h-20 text-xl font-semibold"
            disabled={busy || !writable}
            onClick={() => submitTap('out', 1)}
            icon={<Minus className="size-6" />}
            data-testid="clicker-out-1"
          >
            OUT −1
          </Button>
        </div>

        {!writable && (
          <p className="mt-3 text-xs text-muted">
            Signed in as Viewer (read-only). Switch to Door Staff or Event Manager to count at the gate.
          </p>
        )}
      </Card>

      <Section title="Recent gate taps" description="Everyone can read live counts; only the tapper can edit or delete their own entry.">
        {taps.length === 0 ? (
          <EmptyState title="No taps recorded yet">Use the clicker above to start counting guests.</EmptyState>
        ) : (
          <TableWrap label="Recent taps">
            <Table>
              <thead>
                <Tr>
                  <Th>Time</Th>
                  <Th>Gate</Th>
                  <Th>Direction</Th>
                  <Th numeric>Count</Th>
                  <Th>Logged by</Th>
                  <Th>Actions</Th>
                </Tr>
              </thead>
              <tbody>
                {taps.slice(0, 20).map((t) => {
                  const isMine = t.tapperSub === actor.sub;
                  return (
                    <Tr key={t.id} data-testid={`tap-row-${t.id}`}>
                      <Td muted className="font-mono text-xs">
                        {new Date(t.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </Td>
                      <Td>{t.gate}</Td>
                      <Td>
                        <Badge tone={t.dir === 'in' ? 'ok' : 'neutral'}>{t.dir === 'in' ? 'In' : 'Out'}</Badge>
                      </Td>
                      <Td numeric>{t.count}</Td>
                      <Td>{t.tapperName}</Td>
                      <Td>
                        {isMine ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() => handleBumpTap(t.id, t.count + 1)}
                            >
                              +1
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label="Delete tap"
                              disabled={busy}
                              icon={<Trash2 className="size-3.5" />}
                              onClick={() => handleDeleteTap(t.id)}
                            />
                          </div>
                        ) : (
                          <span
                            data-testid="tap-readonly-badge"
                            className="inline-flex items-center gap-1 text-xs text-muted"
                          >
                            <Lock className="size-3" /> Read-only
                          </span>
                        )}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Section>

      {toast && <Toast message={toast} onDone={() => setToast(null)} />}
    </div>
  );
}
