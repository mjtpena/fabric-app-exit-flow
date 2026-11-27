import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Square } from 'lucide-react';

import { Button, FloatingPanel, supportsWebGL, useReducedMotion } from '@x10/shared/ui';

import { formatSeconds, type CapacityBreakdown, type HeadcountSummary } from '../domain/rules';
import type { Hall } from '../model';
import { EvacuationSvg } from './EvacuationSvg';
import type { StageLens } from './hallGeometry';

const EvacuationCanvas = lazy(() => import('./EvacuationCanvas'));

export function EvacuationStage({
  hall,
  capacity,
  headcount,
  lens,
  focusedExitId,
  onSelectExit,
  initialDrill = false,
}: {
  hall: Hall;
  capacity: CapacityBreakdown;
  headcount: HeadcountSummary;
  lens: StageLens;
  focusedExitId: string | null;
  onSelectExit: (exitId: string | null) => void;
  initialDrill?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const useSvgFallback = !supportsWebGL() || reducedMotion;

  const [drillActive, setDrillActive] = useState(initialDrill);
  const [drillElapsedSec, setDrillElapsedSec] = useState(0);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);

  const clearTimeSec = capacity.egress.egressSecondsFor(headcount.headcount);
  // Accelerated playback (12× real time) so a 125 s evacuation plays smoothly in ~10 s
  const speed = 12;

  useEffect(() => {
    if (!drillActive || reducedMotion) {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
      return;
    }

    const tick = (ts: number) => {
      if (document.hidden) {
        lastTsRef.current = ts;
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      if (lastTsRef.current != null) {
        const dt = (ts - lastTsRef.current) / 1000;
        setDrillElapsedSec((prev) => {
          const next = prev + dt * speed;
          if (!Number.isFinite(clearTimeSec) || next >= clearTimeSec) {
            return Number.isFinite(clearTimeSec) ? clearTimeSec : prev;
          }
          return next;
        });
      }
      lastTsRef.current = ts;
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
    };
  }, [drillActive, reducedMotion, clearTimeSec]);

  const toggleDrill = () => {
    if (drillActive) {
      setDrillActive(false);
      setDrillElapsedSec(0);
    } else {
      setDrillActive(true);
      setDrillElapsedSec(reducedMotion && Number.isFinite(clearTimeSec) ? clearTimeSec * 0.45 : 0);
    }
  };

  const resetDrill = () => {
    setDrillElapsedSec(0);
    setDrillActive(true);
  };

  const props = {
    hall,
    capacity,
    headcount,
    lens,
    focusedExitId,
    onSelectExit,
    drillActive,
    drillElapsedSec,
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <div className="h-full w-full md:w-[calc(100%-var(--side-w,0px))] md:mr-[var(--side-w,0px)]">
        {useSvgFallback ? (
          <EvacuationSvg {...props} />
        ) : (
          <Suspense fallback={<EvacuationSvg {...props} />}>
            <EvacuationCanvas {...props} />
          </Suspense>
        )}
      </div>

      {/* Floating drill control bar: top-left on phone (away from Legend), centered above LensBar on desktop */}
      <div className="pointer-events-auto absolute top-3 left-3 z-10 md:top-auto md:bottom-16 md:left-[calc((100%-var(--side-w,0px))/2)] md:-translate-x-1/2">
        <FloatingPanel padding="sm" className="flex items-center gap-2.5 px-3 py-1.5">
          <Button
            size="sm"
            variant={drillActive ? 'danger' : 'primary'}
            icon={drillActive ? <Square className="size-3.5" /> : <Play className="size-3.5" />}
            onClick={toggleDrill}
            data-testid="stage-drill-toggle"
          >
            {drillActive ? 'Stop drill' : 'Run drill'}
          </Button>
          {drillActive && (
            <Button
              size="sm"
              variant="ghost"
              icon={<RotateCcw className="size-3.5" />}
              onClick={resetDrill}
            >
              Replay
            </Button>
          )}
          <span className="font-mono text-xs text-muted num" data-testid="stage-clear-time">
            Clear time: <strong className="text-fg">{formatSeconds(clearTimeSec)}</strong>
          </span>
        </FloatingPanel>
      </div>
    </div>
  );
}
