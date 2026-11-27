/**
 * App data types and runtime entity definitions. Keep these in step with rayfin/data/*.ts.
 * Dates are ISO strings in the app; optional fields are `| null`.
 */
import type { EntityDefs } from '@x10/shared/data';
import { AppMarkerDef, PersonDef, type AppMarker, type Person } from '@x10/shared/identity';

export type HallUse = 'reception' | 'banquet' | 'theatre' | 'dance';
export type ExitKind = 'door' | 'double-door' | 'roller' | 'stair';
export type TapDir = 'in' | 'out';

export const limits = {
  hallName: { min: 3, max: 60 },
  exitLabel: { min: 3, max: 30 },
  blockedBy: { max: 60 },
  gate: { max: 20 },
} as const;

export interface Hall {
  id: string;
  hallName: string;
  areaM2: number;
  use: HallUse;
  licenceMax: number;
  staffOnSite: number;
  rsvpYes: number;
  startsAt: string;
  ownerSub: string;
  ownerName: string;
}

export interface Exit {
  id: string;
  hallId: string;
  ownerSub: string;
  label: string;
  widthMm: number;
  kind: ExitKind;
  bearing: number;
  travelM: number;
  blockedBy: string | null;
}

export interface Tap {
  id: string;
  hallId: string;
  at: string;
  dir: TapDir;
  count: number;
  gate: string;
  tapperSub: string;
  tapperName: string;
}

export type Schema = {
  Person: Person;
  AppMarker: AppMarker;
  Hall: Hall;
  Exit: Exit;
  Tap: Tap;
};

export const defs: EntityDefs<Schema> = {
  Person: PersonDef,
  AppMarker: AppMarkerDef,
  Hall: {
    name: 'Hall',
    fields: {
      id: 'uuid',
      hallName: 'text',
      areaM2: 'decimal',
      use: 'set',
      licenceMax: 'int',
      staffOnSite: 'int',
      rsvpYes: 'int',
      startsAt: 'date',
      ownerSub: 'text',
      ownerName: 'text',
    },
  },
  Exit: {
    name: 'Exit',
    fields: {
      id: 'uuid',
      hallId: 'uuid',
      ownerSub: 'text',
      label: 'text',
      widthMm: 'int',
      kind: 'set',
      bearing: 'int',
      travelM: 'decimal',
      blockedBy: 'text',
    },
  },
  Tap: {
    name: 'Tap',
    fields: {
      id: 'uuid',
      hallId: 'uuid',
      at: 'date',
      dir: 'set',
      count: 'int',
      gate: 'text',
      tapperSub: 'text',
      tapperName: 'text',
    },
  },
};
