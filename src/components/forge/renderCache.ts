import { server } from "@jahia/javascript-modules-library";
import type { RenderContext } from "org.jahia.services.render";

/** Seconds a rendered detail page is kept before it is rendered again. */
const DETAIL_CACHE_SECONDS = 300;
/** Seconds a rendered module list page is kept before it is rendered again. */
const LIST_CACHE_SECONDS = 60;

/**
 * Detail page (module / package template). Per user, as the page chrome shows the viewer's name.
 * Edits below the entry flush it through addSubtreeCacheDependency.
 */
export const DETAIL_CACHE_PROPERTIES = {
  "cache.perUser": "true",
  "cache.expiration": String(DETAIL_CACHE_SECONDS),
};

/** Module list: one cached page per filter, sort and page number read from the URL. */
export const LIST_CACHE_PROPERTIES = {
  "cache.requestParameters": "src_terms,status,category,sort,page",
  "cache.expiration": String(LIST_CACHE_SECONDS),
};

const REGEXP_SPECIAL_CHARS = /[.*+?^${}()|[\]\\]/g;

/** A pattern matching the full path of every node below `path`. */
export function subtreePattern(path: string): string {
  return `${path.replaceAll(REGEXP_SPECIAL_CHARS, "\\$&")}/.*`;
}

/** Flush the current fragment when any node below `path` changes. */
export function addSubtreeCacheDependency(path: string, renderContext: RenderContext): void {
  server.render.addCacheDependency({ flushOnPathMatchingRegexp: subtreePattern(path) }, renderContext);
}
