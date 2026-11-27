import { AlertTriangle, ShieldAlert } from 'lucide-react';

import { Callout } from '@x10/shared/ui';

import type { HeadcountSummary } from '../domain/rules';

export function HoldBanner({ headcount }: { headcount: HeadcountSummary }) {
  if (headcount.status === 'ok') return null;

  if (headcount.holdEntry) {
    return (
      <div data-testid="hold-entry-banner">
        <Callout
          tone="bad"
          icon={<ShieldAlert className="size-4" />}
          title="Hold entry — one in, one out"
        >
          Live headcount ({headcount.headcount}) has reached safe capacity ({headcount.capacity}).
          Hold new arrivals until guests exit.
        </Callout>
      </div>
    );
  }

  return (
    <div data-testid="warn-entry-banner">
      <Callout
        tone="warn"
        icon={<AlertTriangle className="size-4" />}
        title={`Approaching capacity (${Math.round(headcount.ratio * 100)}%)`}
      >
        {headcount.headroom} places left before hold-entry threshold ({headcount.headcount} of{' '}
        {headcount.capacity}).
      </Callout>
    </div>
  );
}
