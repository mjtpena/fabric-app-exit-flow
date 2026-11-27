import { Callout, Card, PageHeader, Section, Table, TableWrap, Td, Th, Tr } from '@x10/shared/ui';

import {
  ARRIVAL_MEAN_MIN,
  ARRIVAL_SD_MIN,
  BOUNDARY_LAYER_M,
  DEPARTURE_START_MIN,
  FLOW_RATE_PER_M,
  HOLD_RATIO,
  M2_PER_PERSON,
  NO_SHOW,
  TARGET_EVAC_SEC,
  WALK_MS,
  WARN_RATIO,
} from '../domain/config';

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-16">
      <PageHeader
        title="About Exit Flow"
        subtitle="Real venue capacity, door count and evacuation drill monitor"
      />

      <Card className="space-y-3 p-5 text-sm leading-relaxed text-fg">
        <p>
          <strong>Exit Flow</strong> works out a room&apos;s real safe capacity from three independent
          limits — floor area, venue licence, and hydraulic exit egress — counts arrivals and departures
          at the door, and runs a top-down evacuation drill showing how long the room takes to clear if
          the largest exit is lost.
        </p>
        <p className="text-muted">
          Use <strong>Floor Plan</strong> to inspect live crowd density, switch lenses (keys 1–5), or run
          an evacuation drill. Door staff use <strong>Clicker</strong> (or View as Door Staff) to count
          at each gate; Fire Wardens use <strong>Walk Exits</strong> to flag or clear obstructions; and
          the <strong>Capacity Card</strong> prints the official notice for the entrance.
        </p>
      </Card>

      <Section title="Calculation rules &amp; thresholds">
        <TableWrap label="Exit Flow rules and constants">
          <Table density="compact">
            <thead>
              <Tr>
                <Th>Rule</Th>
                <Th>Formula / Constant</Th>
                <Th>Default</Th>
              </Tr>
            </thead>
            <tbody>
              <Tr>
                <Td className="font-medium text-fg">1. Floor area limit</Td>
                <Td muted>floor(areaM2 / m² per person) − staffOnSite</Td>
                <Td numeric>
                  Rec {M2_PER_PERSON.reception} · Th {M2_PER_PERSON.theatre} · Banq {M2_PER_PERSON.banquet} m²
                </Td>
              </Tr>
              <Tr>
                <Td className="font-medium text-fg">2. Hydraulic exit flow</Td>
                <Td muted>(widthMm/1000 − {BOUNDARY_LAYER_M.toFixed(2)} m) × {FLOW_RATE_PER_M} p/s/m</Td>
                <Td numeric>Largest exit lost</Td>
              </Tr>
              <Tr>
                <Td className="font-medium text-fg">2b. Evacuation time</Td>
                <Td muted>travelM / {WALK_MS.toFixed(1)} m/s + N / Σflow</Td>
                <Td numeric>Target ≤ {TARGET_EVAC_SEC} s</Td>
              </Tr>
              <Tr>
                <Td className="font-medium text-fg">3. Real capacity</Td>
                <Td muted>min(areaLimit, licenceMax, egressCapacity)</Td>
                <Td numeric>Names binding limit</Td>
              </Tr>
              <Tr>
                <Td className="font-medium text-fg">4. Headcount &amp; hold</Td>
                <Td muted>Σ in − Σ out + staffOnSite</Td>
                <Td numeric>
                  Warn {Math.round(WARN_RATIO * 100)}% · Hold {Math.round(HOLD_RATIO * 100)}%
                </Td>
              </Tr>
              <Tr>
                <Td className="font-medium text-fg">5. Peak forecast</Td>
                <Td muted>
                  rsvpYes × (1 − {Math.round(NO_SHOW * 100)}%) · N({ARRIVAL_MEAN_MIN}m, {ARRIVAL_SD_MIN}m)
                </Td>
                <Td numeric>Depart &gt; {DEPARTURE_START_MIN / 60} h</Td>
              </Tr>
            </tbody>
          </Table>
        </TableWrap>
      </Section>

      <Callout tone="info" title="Operational support only">
        Exit Flow implements standard hydraulic egress approximations (boundary-layer deduction,
        loss-of-largest-exit assumption, 150 s target clear time) to support event safety planning and
        door operations. It does not replace a certified fire-engineering assessment or local licensing
        requirements.
      </Callout>
    </div>
  );
}
