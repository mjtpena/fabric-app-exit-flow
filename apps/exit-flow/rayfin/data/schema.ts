import { AppMarker } from './AppMarker.js';
import { Exit } from './Exit.js';
import { Hall } from './Hall.js';
import { Person } from './Person.js';
import { Tap } from './Tap.js';

export type AppSchema = {
  Person: Person;
  AppMarker: AppMarker;
  Hall: Hall;
  Exit: Exit;
  Tap: Tap;
};

export const schema = [Person, AppMarker, Hall, Exit, Tap];
