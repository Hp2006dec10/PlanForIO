import { useCallback, useRef, useState, type SetStateAction } from 'react';

type Update<T> = (value: T) => T;

// Keep server data separate from pending edits so a failed edit can be removed independently.
export function useOptimisticResource<T>(initial: T) {
  const [state, setState] = useState({ base: initial, edits: new Map<symbol, Update<T>>() });
  const generation = useRef(0);
  const pending = useRef(new Set<symbol>());
  const setData = useCallback((value: SetStateAction<T>) => {
    setState(previous => ({ ...previous,
      base: typeof value === 'function' ? (value as Update<T>)(previous.base) : value,
    }));
  }, []);
  const capture = useCallback(() => {
    const version = generation.current;
    return () => version === generation.current && pending.current.size === 0;
  }, []);
  const mutate = useCallback((update: Update<T>) => {
    const id = Symbol();
    generation.current++;
    pending.current.add(id);
    setState(previous => ({ ...previous, edits: new Map(previous.edits).set(id, update) }));
    function settle(reconcile?: Update<T>) {
      if (!pending.current.delete(id)) return;
      generation.current++;
      setState(previous => {
        const edits = new Map(previous.edits);
        edits.delete(id);
        return { base: reconcile ? reconcile(previous.base) : previous.base, edits };
      });
    }
    return { commit: (reconcile = update) => settle(reconcile), rollback: () => settle() };
  }, []);
  let data = state.base;
  for (const update of state.edits.values()) data = update(data);
  return { data, setData, capture, mutate };
}
