import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Draft } from "./view";

/**
 * One person's own changes to a view, kept until they press Reset or Save for everyone.
 *
 * Kept in this browser tab only (sessionStorage), and signing out clears it. Tables with the same
 * id share one draft. The server has no storage, so the first render never uses it: React asks for
 * it right after, and both sides draw the same thing first.
 */
export type Own = { draft: Draft; collapsed: string[] };
type Store = { value: Own; subs: Set<() => void>; key: string | null; loaded: boolean };

const NONE: Own = { draft: {}, collapsed: [] };
const PREFIX = "gf-table-";
const stores = new Map<string, Store>();

const newStore = (key: string | null): Store => ({
  value: NONE,
  subs: new Set(),
  key,
  loaded: key === null,
});

function storeFor(id: string | null): Store {
  if (id === null || typeof window === "undefined") return newStore(null);
  const known = stores.get(id);
  if (known) return known;
  const store = newStore(PREFIX + id);
  stores.set(id, store);
  return store;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function load(store: Store) {
  if (store.loaded || !store.key) return;
  store.loaded = true;
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(store.key) ?? "null");
    if (isObject(saved) && isObject(saved.draft) && Array.isArray(saved.collapsed))
      store.value = saved as Own;
  } catch {
    /* unreadable or blocked: start with no changes */
  }
}

function write(store: Store, value: Own) {
  store.value = value;
  if (store.key) {
    try {
      sessionStorage.setItem(store.key, JSON.stringify(value));
    } catch {
      /* full or private: lasts until the page is left */
    }
  }
  store.subs.forEach((f) => f());
}

/** The draft with this id. A null id keeps it only while `scope` stays the same, and saves nothing. */
export function useOwn(id: string | null, scope: string) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new scope starts a new, empty draft
  const store = useMemo(() => storeFor(id), [id, scope]);
  const own = useSyncExternalStore(
    useCallback(
      (changed: () => void) => {
        store.subs.add(changed);
        // React reads the value again right after this, so a kept draft shows on the next frame.
        load(store);
        return () => void store.subs.delete(changed);
      },
      [store],
    ),
    () => store.value,
    () => NONE,
  );
  const update = useCallback((next: (now: Own) => Own) => write(store, next(store.value)), [store]);
  return [own, update] as const;
}
