import { useMemo, useState } from 'react';

import { SimpleLineChart } from '@x10/shared/charts';
import {
  Badge,
  Card,
  DataState,
  ErrorPanel,
  FilterSelect,
  PageHeader,
  Section,
  Stat,
  StatStrip,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { EvacuationStage } from '../components/EvacuationStage';
import { useVenueData } from '../components/useVenueData';
import { TARGET_EVAC_SEC } from '../domain/config';
import { computeEgressModel, formatSeconds } from '../domain/rules';

export function DrillPage() {
  const { state, snapshot, bundle, selectedHallId, setSelectedHallId, reload } = useVenueData(10000);
  const [overrideLost, setOverrideLost] = useState<string>('auto');
  const [simHeadcount, setSimHeadcount] = useState<number | null>(null);
  const [focusedExitId, setFocusedExitId] = useState<string | null>(null);

  const effectiveHeadcount = simHeadcount ?? bundle?.headcount.headcount ?? 0;

  const customEgress = useMemo(() => {
    if (!bundle) return null;
    if (overrideLost === 'auto') return bundle.capacity.egress;
    return computeEgressModel(bundle.exits, overrideLost);
  }, [bundle, overrideLost]);

  if (state.error) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <ErrorPanel error={state.error} onRetry={reload} />
      </div>
    );
  }

  if (!bundle || !snapshot || !customEgress) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <DataState state={state} isEmpty={(d) => d.halls.length === 0}>
          {() => <div />}
        </DataState>
      </div>
    );
  }

  const { hall, capacity, forecast } = bundle;
  const clearTimeSec = customEgress.egressSecondsFor(effectiveHeadcount);
  const passesTarget = clearTimeSec <= TARGET_EVAC_SEC;

  const drillCapacity = {
    ...capacity,
    egress: customEgress,
    egressCapacity: customEgress.egressCapacity,
  };

  const drillHeadcount = {
    ...bundle.headcount,
    headcount: effectiveHeadcount,
    ratio: capacity.capacity > 0 ? effectiveHeadcount / capacity.capacity : 0,
  };

  const lostOptions = [
    { value: 'auto', label: 'Largest unblocked exit (standard)' },
    ...bundle.exits
      .filter((e) => !e.blockedBy)
      .map((e) => ({ value: e.id, label: `Lose: ${e.label} (${e.widthMm}mm)` })),
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      <PageHeader
        title="Evacuation Drill"
        subtitle={`${hall.hallName} · hydraulic egress simulation with loss of largest exit`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {snapshot.halls.length > 1 && (
              <FilterSelect
                label="Hall"
                value={selectedHallId}
                onChange={(v) => {
                  setSelectedHallId(v);
                  setSimHeadcount(null);
                  setOverrideLost('auto');
                }}
                options={snapshot.halls.map((h) => ({ value: h.id, label: h.hallName }))}
              />
            )}
            <FilterSelect label="Lost exit" value={overrideLost} onChange={setOverrideLost} options={lostOptions} />
          </div>
        }
      />

      <StatStrip columns={4}>
        <Stat
          label="Clear time"
          value={formatSeconds(clearTimeSec)}
          hint={passesTarget ? `Within ${TARGET_EVAC_SEC}s target` : `Exceeds ${TARGET_EVAC_SEC}s target`}
          tone={passesTarget ? 'ok' : 'bad'}
        />
        <Stat
          label="Egress capacity"
          value={customEgress.egressCapacity}
          hint={`${customEgress.remainingCount} open exits active`}
          tone="brand"
        />
        <Stat
          label="Total flow"
          value={`${customEgress.totalFlowPps.toFixed(2)} p/s`}
          hint={`Avg travel ${customEgress.avgTravelM.toFixed(1)} m`}
        />
        <Stat
          label="Simulated crowd"
          value={effectiveHeadcount}
          hint={`Live count: ${bundle.headcount.headcount}`}
        />
      </StatStrip>

      <Card className="overflow-hidden p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-sm">
            <label htmlFor="sim-headcount" className="font-medium text-fg">
              Crowd size
            </label>
            <input
              id="sim-headcount"
              type="range"
              min={20}
              max={Math.max(300, capacity.capacity + 80)}
              value={effectiveHeadcount}
              onChange={(e) => setSimHeadcount(Number(e.target.value))}
              className="w-44 accent-[var(--accent-9)]"
            />
            <span className="font-mono text-xs text-muted num">{effectiveHeadcount} people</span>
          </div>
          {simHeadcount !== null && (
            <button
              type="button"
              onClick={() => setSimHeadcount(null)}
              className="text-xs font-medium text-accent-11 hover:underline"
            >
              Reset to live ({bundle.headcount.headcount})
            </button>
          )}
        </div>

        <div className="h-[460px] w-full rounded-xl border border-line bg-bg">
          <EvacuationStage
            hall={hall}
            capacity={drillCapacity}
            headcount={drillHeadcount}
            lens="egress"
            focusedExitId={focusedExitId}
            onSelectExit={setFocusedExitId}
            initialDrill
          />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Section title="Peak attendance forecast" description="Expected arrivals (85% of RSVPs) vs safe capacity over the event.">
          <Card className="p-4">
            <SimpleLineChart
              height={240}
              title="Projected attendance vs capacity"
              summary={`Peak ${forecast.peakHeadcount} vs safe capacity ${capacity.capacity}`}
              data={forecast.points as unknown as Record<string, unknown>[]}
              xKey="label"
              series={[
                { key: 'projected', label: 'Projected headcount' },
                { key: 'capacity', label: 'Safe capacity' },
              ]}
            />
          </Card>
        </Section>

        <Section title="Exit flow schedule" description="Per-exit effective width (minus 0.30 m boundary layer) and share of drill load.">
          <TableWrap label="Drill exit schedule">
            <Table density="compact">
              <thead>
                <Tr>
                  <Th>Exit</Th>
                  <Th numeric>Width</Th>
                  <Th numeric>Flow</Th>
                  <Th numeric>Share</Th>
                  <Th>Role</Th>
                </Tr>
              </thead>
              <tbody>
                {customEgress.exits.map((m) => (
                  <Tr key={m.exit.id} selected={focusedExitId === m.exit.id} onClick={() => setFocusedExitId(m.exit.id)}>
                    <Td className="font-medium text-fg">{m.exit.label}</Td>
                    <Td numeric>{m.exit.widthMm}mm</Td>
                    <Td numeric>{m.flowPps.toFixed(2)}</Td>
                    <Td numeric>{Math.round(m.flowShare * 100)}%</Td>
                    <Td>
                      {m.blocked ? (
                        <Badge tone="bad">Blocked</Badge>
                      ) : m.lostInDrill ? (
                        <Badge tone="warn">Lost</Badge>
                      ) : m.isBottleneck ? (
                        <Badge tone="warn">Bottleneck</Badge>
                      ) : (
                        <Badge tone="ok">Active</Badge>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        </Section>
      </div>
    </div>
  );
}
