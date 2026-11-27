import {
  Badge,
  Card,
  DataState,
  ErrorPanel,
  FilterSelect,
  Meter,
  PageHeader,
  Stat,
  StatStrip,
} from '@x10/shared/ui';

import { HoldBanner } from '../components/HoldBanner';
import { useVenueData } from '../components/useVenueData';
import { formatSeconds } from '../domain/rules';

export function BoardPage() {
  const { state, snapshot, bundle, selectedHallId, setSelectedHallId, reload } = useVenueData(5000);

  if (state.error) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <ErrorPanel error={state.error} onRetry={reload} />
      </div>
    );
  }

  if (!bundle || !snapshot) {
    return (
      <div className="mx-auto max-w-6xl p-6">
        <DataState state={state} isEmpty={(d) => d.halls.length === 0}>
          {() => <div />}
        </DataState>
      </div>
    );
  }

  const { hall, capacity, headcount } = bundle;
  const clearTimeSec = capacity.egress.egressSecondsFor(headcount.headcount);
  const tone = headcount.status === 'hold' ? 'bad' : headcount.status === 'warn' ? 'warn' : 'ok';

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-16">
      <PageHeader
        title="Marshal's Board"
        subtitle={`${hall.hallName} · live wall-screen telemetry (refreshes every 5 s)`}
        actions={
          snapshot.halls.length > 1 ? (
            <FilterSelect
              label="Hall"
              value={selectedHallId}
              onChange={setSelectedHallId}
              options={snapshot.halls.map((h) => ({ value: h.id, label: h.hallName }))}
            />
          ) : undefined
        }
      />

      <HoldBanner headcount={headcount} />

      <Card className="p-6 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="font-mono text-xs uppercase tracking-widest text-muted">Live occupancy</div>
            <div className="mt-2 flex items-baseline gap-4">
              <span className="font-mono text-5xl font-bold tracking-tight text-fg num sm:text-6xl">
                {headcount.headcount}
              </span>
              <span className="font-mono text-2xl text-muted num">/ {capacity.capacity}</span>
            </div>
          </div>
          <Badge tone={tone} variant="solid" size="md" pulse={headcount.status !== 'ok'}>
            {headcount.holdEntry
              ? 'HOLD ENTRY — ONE IN, ONE OUT'
              : headcount.status === 'warn'
                ? 'APPROACHING CAPACITY (90%+)'
                : 'ENTRY OPEN'}
          </Badge>
        </div>

        <div className="mt-6">
          <Meter
            value={headcount.headcount}
            max={Math.max(1, capacity.capacity)}
            tone={tone}
            size="lg"
            label="Room capacity utilisation"
            showValue
            markers={[{ value: Math.round(capacity.capacity * 0.9), label: '90% warn' }]}
          />
        </div>
      </Card>

      <StatStrip columns={4}>
        <Stat label="Headroom" value={Math.max(0, headcount.headroom)} hint="Places before hold" tone={tone} />
        <Stat label="Limiting factor" value={capacity.limitingLabel} hint={`Cap ${capacity.capacity}`} />
        <Stat label="Drill clear time" value={formatSeconds(clearTimeSec)} hint="Largest exit lost" />
        <Stat
          label="Exits open"
          value={`${capacity.egress.exits.length - capacity.egress.blockedCount}/${capacity.egress.exits.length}`}
          hint={capacity.egress.blockedCount > 0 ? `${capacity.egress.blockedCount} blocked` : 'All clear'}
          tone={capacity.egress.blockedCount > 0 ? 'bad' : 'ok'}
        />
      </StatStrip>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {capacity.egress.exits.map((m) => (
          <Card key={m.exit.id} className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="truncate font-medium text-fg">{m.exit.label}</div>
              <div className="font-mono text-xs text-muted num">
                {m.exit.widthMm} mm · {m.flowPps.toFixed(2)} p/s
              </div>
            </div>
            <Badge tone={m.blocked ? 'bad' : m.isBottleneck ? 'warn' : 'ok'}>
              {m.blocked ? 'Blocked' : m.lostInDrill ? 'Largest' : m.isBottleneck ? 'Bottleneck' : 'Clear'}
            </Badge>
          </Card>
        ))}
      </div>
    </div>
  );
}
