/**
 * Filter state, one per id, so two views of the same rows (say a table and a board) share it.
 * Nothing is stored until somebody changes the filter: until then the default rules apply.
 * Kept in sessionStorage like the rest of a view's settings, but read only once the table has
 * subscribed in the browser: the server has no storage, and reading it while rendering would
 * draw something different from the server's HTML.
 */
import { useMemo, useRef, useSyncExternalStore } from "react";
import type { FilterConjunction, FilterRule } from "./types";

export type FilterState = { rules: FilterRule[]; conjunction: FilterConjunction };
type Store = { state: FilterState | null; subs: Set<() => void>; key: string | null; loaded: boolean };

const PREFIX = "fn-table-";
const stores = new Map<string, Store>();
const NONE: FilterRule[] = [];

function storeFor(id: string | undefined): Store {
  const found = id ? stores.get(id) : undefined;
  if (found) return found;
  const store: Store = { state: null, subs: new Set(), key: id ? `${PREFIX}${id}-filter` : null, loaded: false };
  if (id && typeof window !== "undefined") stores.set(id, store);
  return store;
}

function load(store: Store) {
  if (store.loaded) return;
  store.loaded = true;
  if (!store.key || store.state) return;
  try {
    const raw = sessionStorage.getItem(store.key);
    if (raw) store.state = JSON.parse(raw) as FilterState;
  } catch {
    /* unreadable: start from the default */
  }
}

function write(store: Store, state: FilterState) {
  store.loaded = true;
  store.state = state;
  if (store.key) {
    try {
      sessionStorage.setItem(store.key, JSON.stringify(state));
    } catch {
      /* full or private: lasts until reload */
    }
  }
  store.subs.forEach((f) => f());
}

/** Set a shared filter from outside the table, e.g. a click on a person elsewhere on the page. */
export const setFilters = (id: string, state: FilterState) => write(storeFor(id), state);

export function useFilters(id: string | undefined, defaults: FilterRule[] = NONE) {
  const store = useMemo(() => storeFor(id), [id]);
  // Made once per store: a new function each render would make React unsubscribe and subscribe again.
  const subscribe = useMemo(
    () => (f: () => void) => {
      store.subs.add(f);
      // React checks the snapshot again right after subscribing, so a saved filter shows on the next frame.
      load(store);
      return () => {
        store.subs.delete(f);
      };
    },
    [store],
  );
  const saved = useSyncExternalStore(subscribe, () => store.state, () => null);
  // Callers often pass a new array each render; keep the old one while it says the same thing,
  // so the filtered rows are not worked out again on every render.
  const stable = useRef(defaults);
  if (stable.current !== defaults && JSON.stringify(stable.current) !== JSON.stringify(defaults)) stable.current = defaults;
  const rules = saved ? saved.rules : stable.current;
  const conjunction = saved ? saved.conjunction : "and";
  return {
    rules,
    conjunction,
    setRules: (next: FilterRule[]) => write(store, { rules: next, conjunction }),
    setConjunction: (next: FilterConjunction) => write(store, { rules, conjunction: next }),
  };
}
