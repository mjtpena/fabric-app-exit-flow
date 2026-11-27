import type { HallUse } from '../model';

/** Floor area per person (m²) by room use. Venue codes may override per hall. */
export const M2_PER_PERSON: Record<HallUse, number> = {
  reception: 0.5,
  theatre: 0.6,
  dance: 0.5,
  banquet: 1.2,
};

/** Hydraulic egress constants (SFPE / UK Green Guide style). */
export const BOUNDARY_LAYER_M = 0.3;
export const FLOW_RATE_PER_M = 1.3; // persons per second per effective metre
export const WALK_MS = 1.0; // metres per second average walk speed
export const TARGET_EVAC_SEC = 150; // 2.5 minutes target clear time

/** Headcount warning and hold-entry thresholds as fractions of real capacity. */
export const WARN_RATIO = 0.9;
export const HOLD_RATIO = 1.0;

/** Peak forecast model constants. */
export const NO_SHOW = 0.15;
export const ARRIVAL_MEAN_MIN = 40;
export const ARRIVAL_SD_MIN = 25;
export const DEPARTURE_START_MIN = 180; // 3 hours after start
export const DEPARTURE_DURATION_MIN = 90;

/** People represented by one dot on the live floor plan (drill uses 1 for small rooms). */
export const LIVE_DOT_PEOPLE = 5;
export const SMALL_ROOM_DRILL_THRESHOLD = 120;
