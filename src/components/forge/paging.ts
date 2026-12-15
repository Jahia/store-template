/**
 * Versions server-rendered per page of a module page's Versions popup. Each version goes through
 * its own Jahia render, and a request with a fresh `ec` parameter skips the page cache, so this is
 * what one uncached request of the page can cost (SEC-857): about 3 s for 200 versions.
 */
export const VERSIONS_PAGE_SIZE = 20;

/** Query parameter that selects the page of the Versions popup. Part of the page's cache key. */
export const VERSIONS_PAGE_PARAM = "versions";

/** Modules per page of a storefront list that stores no page size, such as the list of a new store. */
export const MODULES_PAGE_SIZE = 50;

/** Page size of a storefront list: its `nbOfModulePerPage` when above 0, else `MODULES_PAGE_SIZE`. */
export function modulesPageSize(nbOfModulePerPage: number | null | undefined): number {
  return nbOfModulePerPage && nbOfModulePerPage > 0 ? Number(nbOfModulePerPage) : MODULES_PAGE_SIZE;
}

export interface Page<T> {
  items: T[];
  /** 1-based number of the page returned. */
  page: number;
  pages: number;
  total: number;
  /** 1-based position of the first and last item of the page, 0 when there is none. */
  from: number;
  to: number;
}

/**
 * One page (1-based) of `items`. The page number comes from the URL, so anything that is not a
 * number gives the first page and a number out of range gives the nearest page.
 */
export function pageOf<T>(items: readonly T[], requested: string | null | undefined, size: number): Page<T> {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const parsed = Number.parseInt(requested ?? "", 10);
  const page = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), pages) : 1;
  const start = (page - 1) * size;
  const pageItems = items.slice(start, start + size);
  return {
    items: pageItems,
    page,
    pages,
    total,
    from: pageItems.length > 0 ? start + 1 : 0,
    to: start + pageItems.length,
  };
}
