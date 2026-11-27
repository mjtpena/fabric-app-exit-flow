import { Printer } from 'lucide-react';

import {
  Badge,
  Button,
  Card,
  DataState,
  ErrorPanel,
  FilterSelect,
  PageHeader,
  Table,
  TableWrap,
  Td,
  Th,
  Tr,
} from '@x10/shared/ui';

import { useVenueData } from '../components/useVenueData';
import { formatSeconds } from '../domain/rules';

export function CapacityCardPage() {
  const { state, snapshot, bundle, selectedHallId, setSelectedHallId, reload } = useVenueData(15000);

  if (state.error) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <ErrorPanel error={state.error} onRetry={reload} />
      </div>
    );
  }

  if (!bundle || !snapshot) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <DataState state={state} isEmpty={(d) => d.halls.length === 0}>
          {() => <div />}
        </DataState>
      </div>
    );
  }

  const { hall, capacity, headcount } = bundle;
  const clearTimeSec = capacity.egress.egressSecondsFor(capacity.capacity);

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16">
      <div className="x-noprint">
        <PageHeader
          title="Capacity Card"
          subtitle="Printable venue occupancy certificate matching the live Today calculation"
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
              <Button variant="primary" icon={<Printer className="size-4" />} onClick={() => window.print()}>
                Print sign
              </Button>
            </div>
          }
        />
      </div>

      <Card className="border-2 border-fg/20 p-6 sm:p-10" data-testid="capacity-card-sheet">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
          <div>
            <div className="font-mono text-xs uppercase tracking-widest text-muted">
              Maximum Safe Occupancy Notice
            </div>
            <h2 className="mt-1 font-serif text-3xl text-fg">{hall.hallName}</h2>
            <p className="mt-1 text-sm text-muted">
              Configuration: <strong className="text-fg capitalize">{hall.use}</strong> · Floor area{' '}
              <span className="font-mono num">{hall.areaM2} m²</span> · Staff on site{' '}
              <span className="font-mono num">{hall.staffOnSite}</span>
            </p>
          </div>
          <Badge tone={capacity.limitingFactor === 'egress' ? 'warn' : 'brand'} size="md">
            Limiting factor: {capacity.limitingLabel}
          </Badge>
        </div>

        <div className="my-8 grid grid-cols-1 items-center gap-6 sm:grid-cols-[auto_1fr]">
          <div className="rounded-xl border border-accent-7 bg-accent-3 px-8 py-6 text-center">
            <div className="font-mono text-xs uppercase tracking-widest text-accent-11">Maximum Persons</div>
            <div
              data-testid="capacity-card-number"
              className="mt-1 font-mono text-5xl font-bold tracking-tight text-accent-12 num"
            >
              {capacity.capacity}
            </div>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between border-b border-line py-1.5">
              <span className="text-muted">Floor area limit ({hall.areaM2} m² − {hall.staffOnSite} staff)</span>
              <span className="font-mono font-semibold text-fg num">{capacity.areaLimit}</span>
            </div>
            <div className="flex items-center justify-between border-b border-line py-1.5">
              <span className="text-muted">Venue licence maximum</span>
              <span className="font-mono font-semibold text-fg num">{capacity.licenceMax}</span>
            </div>
            <div className="flex items-center justify-between border-b border-line py-1.5">
              <span className="text-muted">Exit egress limit (largest exit lost, ≤ 150 s)</span>
              <span className="font-mono font-semibold text-fg num">{capacity.egressCapacity}</span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-muted">Full-capacity drill clear time</span>
              <span className="font-mono text-fg num">{formatSeconds(clearTimeSec)}</span>
            </div>
          </div>
        </div>

        <TableWrap label="Certified exit schedule">
          <Table density="compact">
            <thead>
              <Tr>
                <Th>Exit</Th>
                <Th numeric>Width (mm)</Th>
                <Th numeric>Flow (p/s)</Th>
                <Th>Status</Th>
              </Tr>
            </thead>
            <tbody>
              {capacity.egress.exits.map((m) => (
                <Tr key={m.exit.id}>
                  <Td className="font-medium text-fg">{m.exit.label}</Td>
                  <Td numeric>{m.exit.widthMm}</Td>
                  <Td numeric>{m.flowPps.toFixed(2)}</Td>
                  <Td>
                    {m.blocked ? (
                      <Badge tone="bad">Blocked ({m.exit.blockedBy})</Badge>
                    ) : m.lostInDrill ? (
                      <Badge tone="warn">Clear (assumed lost in drill)</Badge>
                    ) : (
                      <Badge tone="ok">Clear</Badge>
                    )}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-xs text-muted">
          <span>Prepared by {hall.ownerName} · Live count at print: {headcount.headcount}</span>
          <span>Hold entry ("one in, one out") at {capacity.capacity} persons.</span>
        </div>
      </Card>
    </div>
  );
}
