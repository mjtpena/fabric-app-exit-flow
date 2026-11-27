import { useEffect, useMemo, useRef } from 'react';

import { useThemeColors } from '@x10/shared/ui';

import type { CapacityBreakdown, HeadcountSummary } from '../domain/rules';
import { formatSeconds } from '../domain/rules';
import type { Hall } from '../model';
import {
  computeHallRect,
  evaluateDrillFrame,
  generateCrowdDots,
  positionExits,
  STAGE_H,
  STAGE_W,
  type StageLens,
} from './hallGeometry';

export interface EvacuationPlanProps {
  hall: Hall;
  capacity: CapacityBreakdown;
  headcount: HeadcountSummary;
  lens: StageLens;
  focusedExitId: string | null;
  onSelectExit: (exitId: string | null) => void;
  drillActive: boolean;
  drillElapsedSec: number;
}

export default function EvacuationCanvas({
  hall,
  capacity,
  headcount,
  lens,
  focusedExitId,
  onSelectExit,
  drillActive,
  drillElapsedSec,
}: EvacuationPlanProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useThemeColors();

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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const parent = canvas.parentElement;
    const cssW = parent ? parent.clientWidth : STAGE_W;
    const cssH = parent ? parent.clientHeight : STAGE_H;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    // Fit 800×540 logical blueprint cleanly into viewport
    const scale = Math.min(cssW / STAGE_W, cssH / STAGE_H) * 0.96;
    const offsetX = (cssW - STAGE_W * scale) / 2;
    const offsetY = (cssH - STAGE_H * scale) / 2;
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    const isDark = theme.dark;
    const floorFill = isDark ? 'rgba(28, 25, 22, 0.92)' : 'rgba(252, 249, 243, 0.96)';
    const gridStroke = isDark ? 'rgba(255, 225, 190, 0.055)' : 'rgba(120, 88, 52, 0.075)';
    const wallStroke = isDark ? '#e6d8c5' : '#2c2520';
    const accent = theme.accent[9] || '#e06b20';
    const warn = theme.warn || '#d97706';
    const bad = theme.bad || '#dc2626';
    const ok = theme.ok || '#16a34a';
    const fg = theme.text || (isDark ? '#f5efe6' : '#1f1a17');
    const muted = theme.muted || (isDark ? '#a89f93' : '#6c6258');

    // Warm subtle room ambient radial glow (festive reception lighting)
    const grad = ctx.createRadialGradient(
      rect.x + rect.w / 2,
      rect.y + rect.h / 2,
      10,
      rect.x + rect.w / 2,
      rect.y + rect.h / 2,
      Math.max(rect.w, rect.h) * 0.65,
    );
    if (isDark) {
      grad.addColorStop(0, 'rgba(234, 128, 52, 0.12)');
      grad.addColorStop(1, 'rgba(20, 18, 16, 0)');
    } else {
      grad.addColorStop(0, 'rgba(234, 128, 52, 0.09)');
      grad.addColorStop(1, 'rgba(255, 252, 247, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(rect.x - 50, rect.y - 50, rect.w + 100, rect.h + 100);

    // Hall floor rectangle with subtle shadow
    ctx.save();
    ctx.shadowColor = isDark ? 'rgba(0,0,0,0.45)' : 'rgba(40,28,15,0.10)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = floorFill;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 6);
    ctx.fill();
    ctx.restore();

    // Architectural 2-metre floor grid
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 6);
    ctx.clip();
    const step = rect.pxPerM * 2;
    ctx.strokeStyle = gridStroke;
    ctx.lineWidth = 1;
    for (let gx = rect.x + step; gx < rect.x + rect.w; gx += step) {
      ctx.beginPath();
      ctx.moveTo(gx, rect.y);
      ctx.lineTo(gx, rect.y + rect.h);
      ctx.stroke();
    }
    for (let gy = rect.y + step; gy < rect.y + rect.h; gy += step) {
      ctx.beginPath();
      ctx.moveTo(rect.x, gy);
      ctx.lineTo(rect.x + rect.w, gy);
      ctx.stroke();
    }

    // Headroom lens: soft capacity fill bar along bottom of floor
    if (lens === 'headroom') {
      const fillRatio = Math.min(1, headcount.ratio);
      ctx.fillStyle =
        headcount.status === 'hold'
          ? 'rgba(220, 38, 38, 0.16)'
          : headcount.status === 'warn'
            ? 'rgba(217, 119, 6, 0.16)'
            : 'rgba(234, 108, 32, 0.12)';
      ctx.fillRect(rect.x, rect.y + rect.h * (1 - fillRatio), rect.w, rect.h * fillRatio);
    }

    // Egress flow lines from floor centre to open exits during drill or egress lens
    if (drillActive || lens === 'egress' || lens === 'load') {
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      for (const ex of exits) {
        if (ex.metric.blocked || ex.metric.lostInDrill) continue;
        ctx.save();
        ctx.strokeStyle = ex.metric.isBottleneck ? warn : accent;
        ctx.globalAlpha = lens === 'load' ? 0.25 + ex.metric.flowShare * 0.65 : 0.28;
        ctx.lineWidth = Math.max(1.5, ex.metric.flowShare * 10);
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(ex.x - ex.nx * 8, ex.y - ex.ny * 8);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Crowd dots (5 people each in live mode)
    for (const d of frame.dots) {
      if (d.exited) continue;
      ctx.beginPath();
      ctx.arc(d.x, d.y, drillActive ? 4.2 : 4.6, 0, Math.PI * 2);
      const isHigh = headcount.status === 'hold';
      ctx.fillStyle = isHigh ? bad : lens === 'blocked' ? muted : accent;
      ctx.globalAlpha = lens === 'blocked' ? 0.42 : 0.88;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = isDark ? 'rgba(20,18,16,0.75)' : 'rgba(255,255,255,0.85)';
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Hall perimeter walls
    ctx.strokeStyle = wallStroke;
    ctx.lineWidth = 4;
    ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);

    // Dimension ticks (architectural scale)
    ctx.fillStyle = muted;
    ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${rect.widthM.toFixed(1)} m × ${rect.depthM.toFixed(1)} m  (${hall.areaM2} m² · ${hall.use})`,
      rect.x + rect.w / 2,
      rect.y + rect.h - 10,
    );

    // Exits carved out of perimeter walls
    for (const ex of exits) {
      const isFocused = focusedExitId === ex.metric.exit.id;
      const isBlocked = ex.metric.blocked;
      const isLost = ex.metric.lostInDrill;
      const isBottleneck = ex.metric.isBottleneck;

      const x1 = ex.x - (ex.tx * ex.gapPx) / 2;
      const y1 = ex.y - (ex.ty * ex.gapPx) / 2;
      const x2 = ex.x + (ex.tx * ex.gapPx) / 2;
      const y2 = ex.y + (ex.ty * ex.gapPx) / 2;

      // Carve opening out of wall
      ctx.save();
      ctx.strokeStyle = floorFill;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Glow for bottleneck or focused exit
      if ((isBottleneck || isFocused) && !isBlocked && !isLost) {
        ctx.shadowColor = isBottleneck ? warn : accent;
        ctx.shadowBlur = 16;
      }

      // Opening indicator bar
      if (isBlocked) {
        ctx.strokeStyle = isDark ? '#3a322c' : '#2a221d';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Diagonal hazard hatch across blocked door
        ctx.strokeStyle = bad;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x1 - ex.nx * 5, y1 - ex.ny * 5);
        ctx.lineTo(x2 + ex.nx * 5, y2 + ex.ny * 5);
        ctx.moveTo(x2 - ex.nx * 5, y2 - ex.ny * 5);
        ctx.lineTo(x1 + ex.nx * 5, y1 + ex.ny * 5);
        ctx.stroke();
      } else if (isLost && (drillActive || lens === 'egress' || lens === 'load')) {
        // Largest exit removed under loss-of-exit drill assumption
        ctx.strokeStyle = warn;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Active open exit door leaf + amber/accent flow indicator
        ctx.strokeStyle = isBottleneck ? warn : isFocused ? accent : ok;
        ctx.lineWidth = isFocused ? 5.5 : 4;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Outward door swing arc
        ctx.strokeStyle = isBottleneck ? warn : muted;
        ctx.lineWidth = 1.25;
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + ex.nx * 12, y1 + ex.ny * 12);
        ctx.lineTo(x2 + ex.nx * 12, y2 + ex.ny * 12);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      // Exit label & hydraulic flow readout
      ctx.save();
      ctx.textAlign = ex.labelAlign;
      ctx.textBaseline = 'middle';
      ctx.font = `${isFocused ? '700' : '600'} 12px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = isBlocked ? bad : isFocused ? accent : fg;
      ctx.fillText(ex.metric.exit.label, ex.labelX, ex.labelY - 7);

      ctx.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = isBlocked ? bad : isBottleneck ? warn : muted;
      const sub = isBlocked
        ? `BLOCKED · ${ex.metric.exit.widthMm}mm`
        : isLost
          ? `${ex.metric.exit.widthMm}mm · ${ex.metric.flowPps.toFixed(2)} p/s (lost in drill)`
          : `${ex.metric.exit.widthMm}mm · ${ex.metric.flowPps.toFixed(2)} p/s${isBottleneck ? ' · bottleneck' : ''}`;
      ctx.fillText(sub, ex.labelX, ex.labelY + 8);
      ctx.restore();
    }

    // Drill stopwatch badge inside top-left of hall
    if (drillActive) {
      ctx.save();
      ctx.fillStyle = isDark ? 'rgba(20, 18, 16, 0.85)' : 'rgba(255, 255, 255, 0.9)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(rect.x + 12, rect.y + 12, 188, 34, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `DRILL  ${formatSeconds(drillElapsedSec)} / ${formatSeconds(clearTimeSec)}`,
        rect.x + 22,
        rect.y + 29,
      );
      ctx.restore();
    }

    ctx.restore();
  }, [theme, rect, exits, frame, hall, headcount, lens, focusedExitId, drillActive, drillElapsedSec, clearTimeSec]);

  const handleClick = (ev: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const bounds = canvas.getBoundingClientRect();
    const cssW = bounds.width;
    const cssH = bounds.height;
    const scale = Math.min(cssW / STAGE_W, cssH / STAGE_H) * 0.96;
    const offsetX = (cssW - STAGE_W * scale) / 2;
    const offsetY = (cssH - STAGE_H * scale) / 2;
    const lx = (ev.clientX - bounds.left - offsetX) / scale;
    const ly = (ev.clientY - bounds.top - offsetY) / scale;

    for (const ex of exits) {
      if (Math.hypot(lx - ex.x, ly - ex.y) < 34 || Math.hypot(lx - ex.labelX, ly - ex.labelY) < 42) {
        onSelectExit(focusedExitId === ex.metric.exit.id ? null : ex.metric.exit.id);
        return;
      }
    }
    onSelectExit(null);
  };

  return (
    <canvas
      ref={canvasRef}
      data-testid="evacuation-canvas"
      aria-label={`Floor plan for ${hall.hallName}, ${exits.length} exits, live headcount ${headcount.headcount}`}
      onClick={handleClick}
      className="h-full w-full cursor-pointer select-none"
    />
  );
}
