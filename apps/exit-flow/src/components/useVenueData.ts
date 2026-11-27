import { useCallback, useMemo, useState } from 'react';

import { useAsync, usePolling } from '@x10/shared/lib';
import { useApp } from '@x10/shared/runtime';

import {
  actorFromPerson,
  buildHallBundle,
  listVenueSnapshot,
  type Actor,
  type HallBundle,
  type VenueSnapshot,
} from '../domain/store';
import type { Schema } from '../model';

const HALL_STORAGE_KEY = 'exit-flow:selected-hall';

export function useVenueData(pollMs = 5000) {
  const { store, me, config } = useApp<Schema>();
  const [selectedHallId, setSelectedHallIdState] = useState<string>(() => {
    try {
      return sessionStorage.getItem(HALL_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const setSelectedHallId = useCallback((id: string) => {
    setSelectedHallIdState(id);
    try {
      sessionStorage.setItem(HALL_STORAGE_KEY, id);
    } catch {
      // ignore storage errors
    }
  }, []);

  const loader = useCallback(() => listVenueSnapshot(store), [store]);
  const state = useAsync<VenueSnapshot>(loader, [loader]);

  usePolling(state.reload, pollMs);

  const actor: Actor = useMemo(() => {
    const persona = config.personas.find((p) => p.sub === me.sub);
    return actorFromPerson(me, persona?.role);
  }, [me, config.personas]);

  const bundle: HallBundle | null = useMemo(() => {
    if (!state.data) return null;
    return buildHallBundle(state.data, selectedHallId);
  }, [state.data, selectedHallId]);

  return {
    state,
    snapshot: state.data,
    bundle,
    actor,
    selectedHallId: bundle?.hall.id ?? selectedHallId,
    setSelectedHallId,
    reload: state.reload,
  };
}
