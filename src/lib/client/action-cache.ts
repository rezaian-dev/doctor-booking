"use client";

// 🧭 Tiny client cache for Server Action reads. Replaces the former SWR layer: every read is a
//    Server Action (no /api/* fetch), results are shared per key, and `invalidateActionCache`
//    re-runs mounted readers after a mutation. Built on useSyncExternalStore (React core).
import { useEffect, useSyncExternalStore } from "react";

type Entry<T> = {
  data?: T;
  error?: unknown;
  loading: boolean;
};

const store = new Map<string, Entry<unknown>>();
type Loader = { load: () => Promise<unknown>; group?: string | undefined };
const loaders = new Map<string, Loader>();
const LAST_PREFIX = "__last:"; // 🧾 last settled data per group (for keepPreviousData)
const inflight = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

const EMPTY: Entry<unknown> = { loading: false };

function emit() {
  listeners.forEach((l) => l());
}

function setEntry(key: string, next: Entry<unknown>) {
  store.set(key, next);
  emit();
}

// 🔄 Run the loader for `key` (deduplicated while a request is in flight).
function revalidate(key: string): Promise<void> {
  const pending = inflight.get(key);
  if (pending) return pending;

  const registered = loaders.get(key);
  if (!registered) return Promise.resolve();

  const prev = store.get(key) ?? EMPTY;
  setEntry(key, { ...prev, loading: true });

  const run = registered
    .load()
    .then((data) => {
      setEntry(key, { data, error: undefined, loading: false });
      if (registered.group) setEntry(`${LAST_PREFIX}${registered.group}`, { data, loading: false });
    })
    .catch((error: unknown) => setEntry(key, { data: prev.data, error, loading: false }))
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, run);
  return run;
}

// ♻️ Mark keys with this prefix stale. Mounted readers re-run now; others refetch on next mount.
//    `clear: true` drops the old data first (use on logout so the next user never sees it).
export function invalidateActionCache(prefix: string, options: { clear?: boolean } = {}): void {
  for (const key of [...store.keys()]) {
    if (key.startsWith(prefix) && !loaders.has(key)) store.delete(key);
  }
  for (const key of [...loaders.keys()]) {
    if (!key.startsWith(prefix)) continue;
    if (options.clear) setEntry(key, EMPTY);
    void revalidate(key);
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export type ActionCacheState<T> = {
  data: T | undefined;
  error: unknown;
  /** True until the first result for this key arrives. */
  isLoading: boolean;
  /** True while any request for this key is in flight (including background reloads). */
  isValidating: boolean;
  reload: () => Promise<void>;
};

/**
 * Read data through a Server Action. `key` null disables the query. The key must encode every
 * input the loader uses (e.g. the query string), so the registered loader always matches it.
 * `group` + `keepPreviousData`: keep the last settled result of the group visible while a new key loads.
 */
export function useActionCache<T>(
  key: string | null,
  load: () => Promise<T>,
  options: { keepPreviousData?: boolean; group?: string } = {},
): ActionCacheState<T> {
  const group = options.keepPreviousData ? (options.group ?? key ?? "default") : undefined;

  const entry = useSyncExternalStore(
    subscribe,
    () => (key ? store.get(key) : undefined) ?? EMPTY,
    () => EMPTY,
  ) as Entry<T>;

  const last = useSyncExternalStore(
    subscribe,
    () => (group ? (store.get(`${LAST_PREFIX}${group}`) as Entry<T> | undefined)?.data : undefined),
    () => undefined,
  );

  useEffect(() => {
    if (!key) return;
    loaders.set(key, { load, group });
    if (!store.has(key)) void revalidate(key);
    return () => {
      loaders.delete(key);
    };
    // `load`/`group` are intentionally keyed by `key`: the key encodes every loader input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const data = entry.data ?? (group ? last : undefined);
  const isLoading = !!key && entry.data === undefined && entry.error === undefined;

  return {
    data,
    error: entry.error,
    isLoading,
    isValidating: entry.loading,
    reload: () => (key ? revalidate(key) : Promise.resolve()),
  };
}
