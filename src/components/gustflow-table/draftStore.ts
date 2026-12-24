import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import type { Draft } from "./view";

/**
 * One person's own changes to a view, kept until they press Reset or Save for everyone.
 *
 * Kept in this browser tab only (sessionStorage), under the person's id, because a filter holds what
 * they typed. The app says who that is with `DraftOwner`, and calls `forgetDrafts` on sign-out, on its
 * sign-in page and when somebody else signs in, since a sign-in can also end by itself. Tables with
 * the same id share one draft. The server has no storage, so the first render never uses it: React
 * asks for it right after, and both sides draw the same thing first.
 */
export type Own = { draft: Draft; collapsed: string[] };
type Store = { value: Own; subs: Set<() => void>; key: string | null; loaded: boolean };

const NONE: Own = { draft: {}, collapsed: [] };
const PREFIX = "gf-table-";
const stores = new Map<string, Store>();

/** Whose changes these are: the signed-in person's id, from the app frame. */
export const DraftOwner = createContext("");
const keysOf = (person: string) => `${PREFIX}${person}~`;

/** Removes every kept change, or with a person, only what somebody else left in this tab. */
export function forgetDrafts(person?: string) {
  const goes = (key: string) =>
    key.startsWith(PREFIX) && !(person && key.startsWith(keysOf(person)));
  for (const key of stores.keys()) if (goes(key)) stores.delete(key);
  try {
    for (const key of Object.keys(sessionStorage)) if (goes(key)) sessionStorage.removeItem(key);
  } catch {
    /* blocked: nothing was kept */
  }
}

const newStore = (key: string | null): Store => ({
  value: NONE,
  subs: new Set(),
  key,
  loaded: key === null,
});

function storeFor(person: string, id: string | null): Store {
  if (id === null || typeof window === "undefined") return newStore(null);
  const key = keysOf(person) + id;
  const known = stores.get(key);
  if (known) return known;
  const store = newStore(key);
  stores.set(key, store);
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
  const person = useContext(DraftOwner);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new scope starts a new, empty draft
  const store = useMemo(() => storeFor(person, id), [person, id, scope]);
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
