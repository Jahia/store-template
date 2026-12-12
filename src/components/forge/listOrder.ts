/** Order of the store's module list: newest release first (the default), or title A to Z. */
export type ListSort = "recent" | "name";

interface Keyed<T> {
  item: T;
  date: string;
  title: () => string;
}

/** Reads a value the first time it is needed, and keeps it. */
function once(read: () => string): () => string {
  let value: string | undefined;
  return () => {
    if (value === undefined) value = read();
    return value;
  };
}

/**
 * The list entries in display order. Newest release first puts entries released at the same time in
 * title order; an entry with no release date ("") comes last.
 *
 * Each entry's date and title are read once (SEC-857). A sort calls its comparator O(n log n) times,
 * and reading the title from the JCR in the comparator cost about 0.6 s of every uncached request at
 * 5,000 modules. A title is read only when the order needs it, so the newest-first order of entries
 * with distinct dates reads none. The list given is not changed.
 */
export function orderEntries<T>(
  items: readonly T[],
  sort: ListSort,
  date: (item: T) => string,
  title: (item: T) => string,
): T[] {
  const keyed: Keyed<T>[] = items.map((item) => ({ item, date: date(item), title: once(() => title(item)) }));
  const byTitle = (a: Keyed<T>, b: Keyed<T>): number => a.title().localeCompare(b.title());
  const byDateDesc = (a: Keyed<T>, b: Keyed<T>): number => b.date.localeCompare(a.date) || byTitle(a, b);
  // Not toSorted(): ES2023, and SSR runs on GraalJS. `keyed` is a new array, so this sorts no input.
  keyed.sort(sort === "name" ? byTitle : byDateDesc);
  return keyed.map((k) => k.item);
}
