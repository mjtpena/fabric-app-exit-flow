import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Compass,
  DoorClosed,
  Gauge,
  Hand,
  HelpCircle,
  Minus,
  Plus,
  Timer,
  Users,
} from 'lucide-react';

import { useApp } from '@x10/shared/runtime';
import {
  Badge,
  Button,
  Card,
  DataState,
  Dialog,
  EmptyState,
  ErrorPanel,
  FilterSelect,
  InlineError,
  Kbd,
  Legend,
  LensBar,
  StagePage,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Toast,
  TodayPanel,
  Tr,
  useHotkeys,
  useIsDesktop,
  ViewAsSwitch,
  ViewToggle,
  type LegendItem,
  type LensOption,
  type StageView,
  type TodayItem,
} from '@x10/shared/ui';

import { EvacuationStage } from '../components/EvacuationStage';
import { HoldBanner } from '../components/HoldBanner';
import type { StageLens } from '../components/hallGeometry';
import { useVenueData } from '../components/useVenueData';
import { formatSeconds } from '../domain/rules';
import { canRecordTap, recordTap } from '../domain/store';
import type { Schema } from '../model';

const LENSES: LensOption<StageLens>[] = [
  { value: 'density', label: 'Density', swatch: 'var(--accent-9)' },
  { value: 'egress', label: 'Egress', swatch: 'var(--warn-solid)' },
  { value: 'load', label: 'Load', swatch: 'var(--ok-solid)' },
  { value: 'headroom', label: 'Headroom', swatch: 'var(--info-solid)' },
  { value: 'blocked', label: 'Blocked', swatch: 'var(--bad-solid)' },
];

const VIEW_ROLES = [
  { value: 'manager', label: 'Manager', role: 'Full floor plan & drill' },
  { value: 'door', label: 'Door', role: 'Clicker & live count' },
];

export function HomePage() {
  const { store } = useApp<Schema>();
  const isDesktop = useIsDesktop();
  const { state, snapshot, bundle, actor, selectedHallId, setSelectedHallId, reload } = useVenueData(5000);

  const [view, setView] = useState<StageView>('stage');
  const [lens, setLens] = useState<StageLens>('density');
  const [viewRole, setViewRole] = useState<string>(() =>
    actor.sub === 'demo-door' ? 'door' : 'manager',
  );
  const [focusedExitId, setFocusedExitId] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickErr, setQuickErr] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useHotkeys({
    '?': () => setHelpOpen((o) => !o),
    Escape: () => {
      setFocusedExitId(null);
      setHelpOpen(false);
    },
  });

  const todayItems: TodayItem[] = useMemo(() => {
    if (!bundle) return [];
    const { capacity, headcount, forecast } = bundle;
    const items: TodayItem[] = [];

    const blockedExit = capacity.egress.exits.find((e) => e.blocked);
    if (capacity.egress.blockedCount > 0 && blockedExit) {
      items.push({
        id: 'blocked-exits',
        title: `${blockedExit.exit.label} blocked (${blockedExit.exit.blockedBy})`,
        severity: 'bad',
        value: capacity.egress.blockedCount,
        unit: 'blocked',
        lens: 'Blocked',
        meta: 'Lowers egress capacity immediately',
        onClick: () => {
          setLens('blocked');
          setFocusedExitId(blockedExit.exit.id);
        },
      });
    }

    items.push({
      id: 'headroom-now',
      title: headcount.holdEntry ? 'Hold entry — at safe capacity' : 'Headroom remaining now',
      severity: headcount.status === 'hold' ? 'bad' : headcount.status === 'warn' ? 'warn' : 'ok',
      value: Math.max(0, headcount.headroom),
      unit: `of ${headcount.capacity}`,
      lens: 'Headroom',
      meta: `${headcount.headcount} inside (${headcount.guestsOnFloor} guests + ${headcount.staffOnSite} staff)`,
      onClick: () => {
        setLens('headroom');
        setFocusedExitId(null);
      },
    });

    items.push({
      id: 'projected-peak',
      title:
        forecast.overCapacityBy > 0
          ? `Projected peak exceeds capacity by ${forecast.overCapacityBy}`
          : 'Projected peak fits within capacity',
      severity: forecast.overCapacityBy > 0 ? 'warn' : 'ok',
      value: forecast.peakHeadcount,
      unit: `cap ${capacity.capacity}`,
      lens: 'Density',
      meta: `From ${bundle.hall.rsvpYes} RSVPs (15% no-show)`,
      onClick: () => {
        setLens('density');
        setFocusedExitId(null);
      },
    });

    const bottleneck = capacity.egress.exits.find((e) => e.isBottleneck);
    items.push({
      id: 'limiting-factor',
      title: `Limiting factor: ${capacity.limitingLabel}`,
      severity: capacity.limitingFactor === 'egress' ? 'warn' : 'info',
      value: capacity.capacity,
      unit: 'max',
      lens: 'Egress',
      meta: `Clear time ${formatSeconds(capacity.egress.egressSecondsFor(headcount.headcount))}`,
      onClick: () => {
        setLens('egress');
        setFocusedExitId(bottleneck?.exit.id ?? null);
      },
    });

    return items;
  }, [bundle]);

  const legendItems: LegendItem[] = useMemo(() => {
    if (!bundle) return [];
    const { capacity } = bundle;
    return [
      { label: '1 dot = 5 people (live)', color: 'var(--accent-9)', shape: 'dot' },
      { label: 'Open exit', color: 'var(--ok-solid)', shape: 'line' },
      { label: 'Bottleneck exit', color: 'var(--warn-solid)', shape: 'line' },
      { label: 'Lost largest exit (drill)', color: 'var(--warn-solid)', shape: 'dash' },
      {
        label: 'Blocked exit',
        color: 'var(--bad-solid)',
        shape: 'square',
        value: capacity.egress.blockedCount,
      },
    ];
  }, [bundle]);

  const handleQuickTap = async (dir: 'in' | 'out', count = 1) => {
    if (!bundle) return;
    setQuickErr(null);
    setQuickBusy(true);
    try {
      const openGate = bundle.exits.find((e) => !e.blockedBy)?.label.slice(0, 20) ?? 'Main';
      await recordTap(store, { hallId: bundle.hall.id, dir, count, gate: openGate }, actor);
      await reload();
      setToastMsg(`${dir === 'in' ? '+' : '−'}${count} logged at ${openGate}`);
    } catch (e) {
      setQuickErr(e instanceof Error ? e.message : 'Could not log tap.');
    } finally {
      setQuickBusy(false);
    }
  };

  if (state.error) {
    return (
      <div className="p-6">
        <ErrorPanel error={state.error} onRetry={reload} />
      </div>
    );
  }

  if (!bundle || !snapshot) {
    return (
      <div className="p-6">
        <DataState
          state={state}
          isEmpty={(d) => d.halls.length === 0}
          empty={<EmptyState title="No venue halls configured">Add a hall to begin monitoring capacity.</EmptyState>}
        >
          {() => <div />}
        </DataState>
      </div>
    );
  }

  const { hall, capacity, headcount, forecast } = bundle;
  const focusedMetric = capacity.egress.exits.find((e) => e.exit.id === focusedExitId) ?? null;

  const hallOptions = snapshot.halls.map((h) => ({ value: h.id, label: h.hallName }));

  // Door Staff view-as: streamlined clicker + live headcount number only
  const doorStaffStage = (
    <div
      data-testid="door-staff-view"
      className="flex h-full w-full flex-col items-center justify-center gap-6 px-4 py-12 md:w-[calc(100%-var(--side-w,0px))] md:mr-[var(--side-w,0px)]"
    >
      <div className="w-full max-w-md space-y-4">
        <HoldBanner headcount={headcount} />
        <Card className="p-6 text-center">
          <div className="font-mono text-xs uppercase tracking-wider text-muted">{hall.hallName}</div>
          <div
            data-testid="door-live-headcount"
            className="mt-2 font-mono text-5xl font-bold tracking-tight text-fg num"
          >
            {headcount.headcount}
          </div>
          <div className="mt-1 text-sm text-muted">
            of <strong className="font-mono text-fg num">{capacity.capacity}</strong> safe capacity (
            {Math.max(0, headcount.headroom)} headroom)
          </div>

          {quickErr && (
            <div className="mt-3 text-left">
              <InlineError error={quickErr} />
            </div>
          )}

          <div className="mt-6 grid grid-cols-2 gap-3">
            <Button
              size="lg"
              variant="primary"
              className="h-16 text-lg"
              disabled={quickBusy || !canRecordTap(actor)}
              onClick={() => handleQuickTap('in', 1)}
              icon={<Plus className="size-5" />}
            >
              In +1
            </Button>
            <Button
              size="lg"
              variant="secondary"
              className="h-16 text-lg"
              disabled={quickBusy || !canRecordTap(actor)}
              onClick={() => handleQuickTap('out', 1)}
              icon={<Minus className="size-5" />}
            >
              Out −1
            </Button>
          </div>
          <div className="mt-3 flex justify-center">
            <Link to="/clicker" className="text-xs font-medium text-accent-11 hover:underline">
              Open full gate clicker &amp; undo →
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );

  const listFallback = (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6" data-testid="stage-list-view">
      <HoldBanner headcount={headcount} />

      <StatStrip columns={4}>
        <Stat
          label="Safe capacity"
          value={capacity.capacity}
          hint={`Limited by ${capacity.limitingLabel}`}
          tone={capacity.limitingFactor === 'egress' ? 'warn' : 'brand'}
          icon={<Gauge className="size-4" />}
        />
        <Stat
          label="Live headcount"
          value={headcount.headcount}
          hint={`${headcount.guestsOnFloor} guests + ${headcount.staffOnSite} staff`}
          tone={headcount.status === 'hold' ? 'bad' : headcount.status === 'warn' ? 'warn' : 'ok'}
          icon={<Users className="size-4" />}
        />
        <Stat
          label="Clear time (drill)"
          value={formatSeconds(capacity.egress.egressSecondsFor(headcount.headcount))}
          hint={`Target ≤ 2m 30s · ${capacity.egress.totalFlowPps.toFixed(2)} p/s`}
          icon={<Timer className="size-4" />}
        />
        <Stat
          label="Projected peak"
          value={forecast.peakHeadcount}
          hint={
            forecast.overCapacityBy > 0
              ? `Over capacity by ${forecast.overCapacityBy}`
              : 'Within safe capacity'
          }
          tone={forecast.overCapacityBy > 0 ? 'warn' : 'ok'}
          icon={<AlertTriangle className="size-4" />}
        />
      </StatStrip>

      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-fg">Capacity breakdown</h2>
          <div className="flex items-center gap-2 text-xs text-muted">
            <span>Area limit: <strong className="font-mono text-fg num">{capacity.areaLimit}</strong></span>
            <span>·</span>
            <span>Licence: <strong className="font-mono text-fg num">{capacity.licenceMax}</strong></span>
            <span>·</span>
            <span>Egress (largest lost): <strong className="font-mono text-fg num">{capacity.egressCapacity}</strong></span>
          </div>
        </div>

        <TableWrap label="Exits and hydraulic flow">
          <Table>
            <thead>
              <Tr>
                <Th>Exit</Th>
                <Th>Kind</Th>
                <Th numeric>Width (mm)</Th>
                <Th numeric>Eff. (m)</Th>
                <Th numeric>Flow (p/s)</Th>
                <Th numeric>Travel (m)</Th>
                <Th>Status</Th>
              </Tr>
            </thead>
            <tbody>
              {capacity.egress.exits.map((m) => (
                <Tr key={m.exit.id} selected={focusedExitId === m.exit.id}>
                  <Td className="font-medium text-fg">{m.exit.label}</Td>
                  <Td muted>{m.exit.kind}</Td>
                  <Td numeric>{m.exit.widthMm}</Td>
                  <Td numeric>{m.effectiveWidthM.toFixed(2)}</Td>
                  <Td numeric>{m.flowPps.toFixed(2)}</Td>
                  <Td numeric>{m.exit.travelM}</Td>
                  <Td>
                    {m.blocked ? (
                      <Badge tone="bad">Blocked: {m.exit.blockedBy}</Badge>
                    ) : m.lostInDrill ? (
                      <Badge tone="warn">Lost in drill (largest)</Badge>
                    ) : m.isBottleneck ? (
                      <Badge tone="warn">Bottleneck</Badge>
                    ) : (
                      <Badge tone="ok">Clear</Badge>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      </Card>
    </div>
  );

  return (
    <>
      <StagePage
        label={`Evacuation floor plan for ${hall.hallName}`}
        view={view}
        title={hall.hallName}
        meta={`${headcount.headcount} inside · capacity ${capacity.capacity} (${capacity.limitingLabel}) · ${capacity.egress.exits.length} exits`}
        breadcrumb={[
          { label: 'Exit Flow', onClick: () => setFocusedExitId(null) },
          { label: focusedMetric ? focusedMetric.exit.label : hall.hallName },
        ]}
        topRight={
          <div className="flex flex-wrap items-center gap-2">
            {hallOptions.length > 1 && (
              <FilterSelect
                label="Hall"
                value={selectedHallId}
                onChange={(v) => {
                  setSelectedHallId(v);
                  setFocusedExitId(null);
                }}
                options={hallOptions}
              />
            )}
            <ViewToggle
              value={view}
              onChange={setView}
              stageLabel="Floor plan"
              stageIcon={<Compass />}
              glass={view === 'stage'}
            />
            <Button
              size="sm"
              variant="ghost"
              aria-label="Keyboard shortcuts"
              icon={<HelpCircle className="size-4" />}
              onClick={() => setHelpOpen(true)}
            />
          </div>
        }
        lenses={
          viewRole === 'manager' ? (
            <LensBar lenses={LENSES} value={lens} onChange={setLens} showLabel={false} />
          ) : undefined
        }
        legend={
          viewRole === 'manager' ? (
            <Legend title="Key" items={legendItems} collapsible defaultOpen={isDesktop} />
          ) : undefined
        }
        bottomRight={
          <ViewAsSwitch options={VIEW_ROLES} value={viewRole} onChange={setViewRole} />
        }
        side={
          <div className="space-y-3">
            {headcount.status !== 'ok' && <HoldBanner headcount={headcount} />}
            <TodayPanel
              bare
              title="Today"
              date={`${hall.areaM2} m² · ${hall.use}`}
              items={todayItems}
              activeId={focusedExitId ? 'blocked-exits' : undefined}
            />
            {focusedMetric && (
              <div className="rounded-xl border border-line bg-surface-2 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-fg">{focusedMetric.exit.label}</span>
                  <Badge tone={focusedMetric.blocked ? 'bad' : focusedMetric.isBottleneck ? 'warn' : 'ok'}>
                    {focusedMetric.blocked
                      ? 'Blocked'
                      : focusedMetric.lostInDrill
                        ? 'Lost in drill'
                        : focusedMetric.isBottleneck
                          ? 'Bottleneck'
                          : 'Clear'}
                  </Badge>
                </div>
                <p className="mt-1 font-mono text-muted">
                  {focusedMetric.exit.widthMm} mm · eff {focusedMetric.effectiveWidthM.toFixed(2)} m ·{' '}
                  {focusedMetric.flowPps.toFixed(2)} p/s
                </p>
                {focusedMetric.exit.blockedBy && (
                  <p className="mt-1 text-bad-text">Obstructed by: {focusedMetric.exit.blockedBy}</p>
                )}
                <div className="mt-2 flex gap-2">
                  <Link
                    to="/walk"
                    className="inline-flex items-center gap-1 font-medium text-accent-11 hover:underline"
                  >
                    <DoorClosed className="size-3.5" /> Walk the exits
                  </Link>
                  <Link
                    to="/clicker"
                    className="inline-flex items-center gap-1 font-medium text-accent-11 hover:underline"
                  >
                    <Hand className="size-3.5" /> Clicker
                  </Link>
                </div>
              </div>
            )}
          </div>
        }
        sideCount={todayItems.length}
        stage={
          viewRole === 'door' ? (
            doorStaffStage
          ) : (
            <EvacuationStage
              hall={hall}
              capacity={capacity}
              headcount={headcount}
              lens={lens}
              focusedExitId={focusedExitId}
              onSelectExit={setFocusedExitId}
            />
          )
        }
        list={listFallback}
      />

      <Dialog open={helpOpen} onClose={() => setHelpOpen(false)} title="Keyboard shortcuts">
        <div className="space-y-2 text-sm text-muted">
          <div className="flex items-center justify-between">
            <span>Switch floor plan lens</span>
            <span className="flex gap-1">
              <Kbd>1</Kbd>–<Kbd>5</Kbd>
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Toggle Floor plan / List view</span>
            <Kbd>L</Kbd>
          </div>
          <div className="flex items-center justify-between">
            <span>Switch View as (Manager / Door Staff)</span>
            <Kbd>V</Kbd>
          </div>
          <div className="flex items-center justify-between">
            <span>Clear selection / close dialog</span>
            <Kbd>Esc</Kbd>
          </div>
          <div className="flex items-center justify-between">
            <span>Show shortcuts</span>
            <Kbd>?</Kbd>
          </div>
        </div>
      </Dialog>

      {toastMsg && <Toast message={toastMsg} onDone={() => setToastMsg(null)} />}
    </>
  );
}
