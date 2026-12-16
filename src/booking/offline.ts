/**
 * What the booking screen shows offline: the last schedule it loaded for
 * the signed-in client, kept on this device until sign-out. Nothing here
 * can book: bookings need the server.
 */
export const PRIVATE_PREFIX = 'reservation.private.';
/** Cache Storage names that hold private data (none are created today). */
export const PRIVATE_CACHE_PREFIX = 'reservation-private';

type Store = Pick<
  Storage,
  'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'
>;

export type Saved<T> = { savedAt: string; value: T };

const keyFor = (userId: string, key: string) =>
  `${PRIVATE_PREFIX}${userId}.${key}`;

/** Keeps a copy; a full or blocked storage only loses the offline copy. */
export function remember<T>(
  store: Store,
  userId: string,
  key: string,
  value: T,
  now = new Date()
) {
  try {
    store.setItem(
      keyFor(userId, key),
      JSON.stringify({ savedAt: now.toISOString(), value })
    );
  } catch {
    // Quota or privacy mode: the screen still works online.
  }
}

export function recall<T>(
  store: Store,
  userId: string,
  key: string
): Saved<T> | null {
  try {
    const raw = store.getItem(keyFor(userId, key));
    if (!raw) return null;
    const saved = JSON.parse(raw) as Saved<T>;
    return typeof saved.savedAt === 'string' && 'value' in saved ? saved : null;
  } catch {
    return null;
  }
}

/** Removes every private entry (all users); returns how many. */
export function forgetPrivate(store: Store): number {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k?.startsWith(PRIVATE_PREFIX)) keys.push(k);
  }
  keys.forEach((k) => store.removeItem(k));
  return keys.length;
}

/** Sign-out: the saved schedule and any private Cache Storage entries. */
export async function clearPrivateData(
  store: Store = localStorage,
  cacheStorage:
    | Pick<CacheStorage, 'keys' | 'delete'>
    | undefined = globalThis.caches
) {
  forgetPrivate(store);
  if (!cacheStorage) return;
  const names = await cacheStorage.keys();
  await Promise.all(
    names
      .filter((n) => n.startsWith(PRIVATE_CACHE_PREFIX))
      .map((n) => cacheStorage.delete(n))
  );
}
