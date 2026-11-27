import { useMemo } from 'react';

import { formatSeconds } from '../domain/rules';
import type { EvacuationPlanProps } from './EvacuationCanvas';
import {
  computeHallRect,
  evaluateDrillFrame,
  generateCrowdDots,
  positionExits,
  STAGE_H,
  STAGE_W,
} from './hallGeometry';

/**
 * Complete static SVG architectural floor plan (used for ?nowebgl, reduced motion, and Suspense fallback).
 * Draws the exact same perimeter, exits, widths, flows, and live headcount dots as EvacuationCanvas.
 */
export function EvacuationSvg({
  hall,
  capacity,
  headcount,
  lens,
  focusedExitId,
  onSelectExit,
  drillActive,
  drillElapsedSec,
}: EvacuationPlanProps) {
  const rect = useMemo(() => computeHallRect(hall), [hall]);
  const exits = useMemo(() => positionExits(rect, capacity), [rect, capacity]);
  const baseDots = useMemo(
    () => generateCrowdDots(hall.id, rect, headcount.headcount, exits, drillActive),
    [hall.id, rect, headcount.headcount, exits, drillActive],
  );
  const clearTimeSec = capacity.egress.egressSecondsFor(headcount.headcount);
  const frame = useMemo(
    () =>
      drillActive
        ? evaluateDrillFrame(baseDots, exits, drillElapsedSec, clearTimeSec)
        : { dots: baseDots, remaining: baseDots.length, exited: 0 },
    [baseDots, exits, drillActive, drillElapsedSec, clearTimeSec],
  );

  const gridLinesX: number[] = [];
  const gridLinesY: number[] = [];
  const step = rect.pxPerM * 2;
  for (let gx = rect.x + step; gx < rect.x + rect.w; gx += step) gridLinesX.push(gx);
  for (let gy = rect.y + step; gy < rect.y + rect.h; gy += step) gridLinesY.push(gy);

  const fillRatio = Math.min(1, headcount.ratio);
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;

  return (
    <svg
      data-testid="evacuation-svg"
      viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
      role="img"
      aria-label={`Floor plan for ${hall.hallName}, ${exits.length} exits, live headcount ${headcount.headcount}`}
      className="h-full w-full select-none"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <radialGradient id="hall-warmth" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="var(--accent-9)" stopOpacity="0.11" />
          <stop offset="100%" stopColor="var(--accent-9)" stopOpacity="0" />
        </radialGradient>
        <clipPath id="hall-floor-clip">
          <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx={6} />
        </clipPath>
      </defs>

      {/* Subtle warm ambient reception glow */}
      <rect
        x={rect.x - 50}
        y={rect.y - 50}
        width={rect.w + 100}
        height={rect.h + 100}
        fill="url(#hall-warmth)"
      />

      {/* Floor plate */}
      <rect
        x={rect.x}
        y={rect.y}
        width={rect.w}
        height={rect.h}
        rx={6}
        fill="var(--surface)"
        stroke="var(--fg)"
        strokeWidth={3.5}
      />

      {/* Clipped interior: grid, headroom fill, flow arrows, crowd dots */}
      <g clipPath="url(#hall-floor-clip)">
        {gridLinesX.map((gx) => (
          <line
            key={`gx-${gx}`}
            x1={gx}
            y1={rect.y}
            x2={gx}
            y2={rect.y + rect.h}
            stroke="var(--line)"
            strokeWidth={1}
          />
        ))}
        {gridLinesY.map((gy) => (
          <line
            key={`gy-${gy}`}
            x1={rect.x}
            y1={gy}
            x2={rect.x + rect.w}
            y2={gy}
            stroke="var(--line)"
            strokeWidth={1}
          />
        ))}

        {lens === 'headroom' && (
          <rect
            x={rect.x}
            y={rect.y + rect.h * (1 - fillRatio)}
            width={rect.w}
            height={rect.h * fillRatio}
            fill={
              headcount.status === 'hold'
                ? 'var(--bad-solid)'
                : headcount.status === 'warn'
                  ? 'var(--warn-solid)'
                  : 'var(--accent-9)'
            }
            fillOpacity={0.14}
          />
        )}

        {(drillActive || lens === 'egress' || lens === 'load') &&
          exits
            .filter((e) => !e.metric.blocked && !e.metric.lostInDrill)
            .map((ex) => (
              <line
                key={`flow-${ex.metric.exit.id}`}
                x1={cx}
                y1={cy}
                x2={ex.x - ex.nx * 8}
                y2={ex.y - ex.ny * 8}
                stroke={ex.metric.isBottleneck ? 'var(--warn-solid)' : 'var(--accent-9)'}
                strokeOpacity={lens === 'load' ? 0.25 + ex.metric.flowShare * 0.65 : 0.3}
                strokeWidth={Math.max(1.5, ex.metric.flowShare * 10)}
                strokeDasharray="5 5"
              />
            ))}

        <g data-testid="svg-crowd-dots">
          {frame.dots
            .filter((d) => !d.exited)
            .map((d) => (
              <circle
                key={d.id}
                cx={d.x}
                cy={d.y}
                r={drillActive ? 4.2 : 4.5}
                fill={
                  headcount.status === 'hold'
                    ? 'var(--bad-solid)'
                    : lens === 'blocked'
                      ? 'var(--muted)'
                      : 'var(--accent-9)'
                }
                fillOpacity={lens === 'blocked' ? 0.42 : 0.88}
                stroke="var(--surface)"
                strokeWidth={1}
              />
            ))}
        </g>
      </g>

      {/* Scale caption */}
      <text
        x={cx}
        y={rect.y + rect.h - 10}
        textAnchor="middle"
        fill="var(--muted)"
        fontSize={11}
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
      >
        {rect.widthM.toFixed(1)} m × {rect.depthM.toFixed(1)} m ({hall.areaM2} m² · {hall.use})
      </text>

      {/* Exits around perimeter */}
      {exits.map((ex) => {
        const isFocused = focusedExitId === ex.metric.exit.id;
        const isBlocked = ex.metric.blocked;
        const isLost = ex.metric.lostInDrill;
        const isBottleneck = ex.metric.isBottleneck;
        const x1 = ex.x - (ex.tx * ex.gapPx) / 2;
        const y1 = ex.y - (ex.ty * ex.gapPx) / 2;
        const x2 = ex.x + (ex.tx * ex.gapPx) / 2;
        const y2 = ex.y + (ex.ty * ex.gapPx) / 2;

        const textAnchor =
          ex.labelAlign === 'left' ? 'start' : ex.labelAlign === 'right' ? 'end' : 'middle';

        const sub = isBlocked
          ? `BLOCKED · ${ex.metric.exit.widthMm}mm`
          : isLost
            ? `${ex.metric.exit.widthMm}mm · ${ex.metric.flowPps.toFixed(2)} p/s (lost in drill)`
            : `${ex.metric.exit.widthMm}mm · ${ex.metric.flowPps.toFixed(2)} p/s${isBottleneck ? ' · bottleneck' : ''}`;

        return (
          <g
            key={ex.metric.exit.id}
            data-testid={`svg-exit-${ex.metric.exit.id}`}
            role="button"
            tabIndex={0}
            aria-label={`${ex.metric.exit.label}: ${sub}`}
            className="cursor-pointer outline-none"
            onClick={() => onSelectExit(isFocused ? null : ex.metric.exit.id)}
            onKeyDown={(ev) => {
              if (ev.key === 'Enter' || ev.key === ' ') {
                ev.preventDefault();
                onSelectExit(isFocused ? null : ex.metric.exit.id);
              }
            }}
          >
            {/* Carve wall opening */}
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--surface)" strokeWidth={7} />

            {isBlocked ? (
              <>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--gray-11)" strokeWidth={7} />
                <line
                  x1={x1 - ex.nx * 5}
                  y1={y1 - ex.ny * 5}
                  x2={x2 + ex.nx * 5}
                  y2={y2 + ex.ny * 5}
                  stroke="var(--bad-solid)"
                  strokeWidth={2.2}
                />
                <line
                  x1={x2 - ex.nx * 5}
                  y1={y2 - ex.ny * 5}
                  x2={x1 + ex.nx * 5}
                  y2={y1 + ex.ny * 5}
                  stroke="var(--bad-solid)"
                  strokeWidth={2.2}
                />
              </>
            ) : isLost && (drillActive || lens === 'egress' || lens === 'load') ? (
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="var(--warn-solid)"
                strokeWidth={2.5}
                strokeDasharray="4 3"
              />
            ) : (
              <>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={
                    isBottleneck
                      ? 'var(--warn-solid)'
                      : isFocused
                        ? 'var(--accent-9)'
                        : 'var(--ok-solid)'
                  }
                  strokeWidth={isFocused ? 5.5 : 4}
                />
                <polyline
                  points={`${x1},${y1} ${x1 + ex.nx * 12},${y1 + ex.ny * 12} ${x2 + ex.nx * 12},${y2 + ex.ny * 12}`}
                  fill="none"
                  stroke={isBottleneck ? 'var(--warn-solid)' : 'var(--muted)'}
                  strokeOpacity={0.65}
                  strokeWidth={1.25}
                />
              </>
            )}

            <text
              x={ex.labelX}
              y={ex.labelY - 5}
              textAnchor={textAnchor}
              fill={isBlocked ? 'var(--bad-text)' : isFocused ? 'var(--accent-11)' : 'var(--fg)'}
              fontSize={12}
              fontWeight={isFocused ? 700 : 600}
            >
              {ex.metric.exit.label}
            </text>
            <text
              x={ex.labelX}
              y={ex.labelY + 10}
              textAnchor={textAnchor}
              fill={isBlocked ? 'var(--bad-text)' : isBottleneck ? 'var(--warn-text)' : 'var(--muted)'}
              fontSize={11}
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {sub}
            </text>
          </g>
        );
      })}

      {/* Drill stopwatch pill */}
      {drillActive && (
        <g>
          <rect
            x={rect.x + 12}
            y={rect.y + 12}
            width={188}
            height={34}
            rx={8}
            fill="var(--surface)"
            stroke="var(--accent-9)"
            strokeWidth={1.5}
          />
          <text
            x={rect.x + 22}
            y={rect.y + 33}
            fill="var(--fg)"
            fontSize={12}
            fontWeight={600}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          >
            DRILL {formatSeconds(drillElapsedSec)} / {formatSeconds(clearTimeSec)}
          </text>
        </g>
      )}
    </svg>
  );
}
