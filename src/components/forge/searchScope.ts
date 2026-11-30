/**
 * Site scope of the storefront search.
 *
 * The search keyword travels as `src_terms`, a parameter name of Jahia's search criteria. On a
 * server that holds other sites, the prevent-cross-sites-access module refuses (404) a request
 * that carries such a parameter without a site scope, because Jahia's search would cover every
 * site. Sending the store's own site key as `src_sites` with the keyword keeps the search working
 * there. The modules list ignores it: it runs its own JCR query under the site.
 */
export const SEARCH_SITE_PARAM = "src_sites";

/** The query-string parts of an active search: the keyword and its site scope, or none. */
export function searchQueryParts(term: string, siteKey: string): string[] {
  if (!term) return [];
  return [`src_terms=${encodeURIComponent(term)}`, `${SEARCH_SITE_PARAM}=${encodeURIComponent(siteKey)}`];
}
