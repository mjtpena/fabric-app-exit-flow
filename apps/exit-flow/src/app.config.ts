/**
 * App configuration. No React imports here: tools/seed-fabric.mjs loads this file in Node to export seed rows.
 */
import type { Persona } from '@x10/shared/identity';
import type { AppConfig } from '@x10/shared/runtime';

import { defs, type Schema } from './model';
import { seed } from './seed';

export const personas: Persona[] = [
  {
    sub: 'demo-manager',
    name: 'Elena Vance',
    email: 'elena@harbourhall.example',
    isAdmin: true,
    role: 'Event Manager',
  },
  {
    sub: 'demo-door',
    name: 'Marcus Chen',
    email: 'marcus@harbourhall.example',
    isAdmin: false,
    role: 'Door Staff',
  },
  {
    sub: 'demo-warden',
    name: 'Priya Nair',
    email: 'priya@harbourhall.example',
    isAdmin: false,
    role: 'Fire Warden',
  },
  {
    sub: 'demo-viewer',
    name: 'Owen Brooks',
    email: 'owen@harbourhall.example',
    isAdmin: false,
    role: 'Viewer',
  },
];

export const config: AppConfig<Schema> = {
  appId: 'exit-flow',
  title: 'Exit Flow',
  tagline: 'Real venue capacity, door count & evacuation drill',
  accent: 'orange',
  logoPaths: [
    'M4 5h10v14H4z',
    'M14 12h7',
    'M18 9l3 3-3 3',
    'M8 12h.01',
  ],
  defs,
  personas,
  seed,
  nav: [
    { to: '/', label: 'Floor Plan', end: true },
    { to: '/clicker', label: 'Clicker' },
    { to: '/drill', label: 'Drill' },
    { to: '/walk', label: 'Walk Exits' },
    { to: '/board', label: 'Board' },
    { to: '/card', label: 'Capacity Card' },
    { to: '/about', label: 'About' },
  ],
};
