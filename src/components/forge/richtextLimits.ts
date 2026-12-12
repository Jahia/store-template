/**
 * Length limits of owner-authored richtext, shared by the server render (sanitizeHtml cuts at them)
 * and the owner editors (which refuse to save above them). No imports, so the client islands can use
 * it without pulling the server sanitizer into the browser bundle.
 *
 * Sanitizing costs about 2 s per MB of HTML on the server, and a request with a fresh cache-buster
 * pays it again. A module page sanitizes 4 fields and the changelogs of one page of versions
 * (VERSIONS_PAGE_SIZE, 20), so these limits bound one page to 576 KiB of richtext (SEC-863).
 */

/** Longest richtext field (description, how to install, FAQ, license), in characters. */
export const MAX_RICHTEXT_LENGTH = 64 * 1024;

/** Longest version changelog, in characters. */
export const MAX_CHANGELOG_LENGTH = 16 * 1024;

export interface RichtextValue<K extends string> {
  key: K;
  html: string;
  max: number;
}

/** The key of the first value longer than its own maximum, or null when every value fits. */
export function firstTooLong<K extends string>(values: readonly RichtextValue<K>[]): K | null {
  const tooLong = values.find((value) => value.html.length > value.max);
  return tooLong ? tooLong.key : null;
}
