/**
 * How the header offers sign-in, and whether sign-in is offered at all.
 *
 * Kept free of engine imports so it is unit-tested in plain Node (test/signIn.test.ts).
 */

/**
 * Path of Jahia's own form-login servlet (`org.jahia.bin.Login`). `URLGenerator.getLogin()`
 * returns it, with no context path, when no login URL provider supplies a page.
 */
const LOGIN_SERVLET_PATH = "/cms/login";

/** Query parameter that carries the page to return to after sign-in. */
const REDIRECT_PARAM = "redirect";

/** Request header that the reverse proxy sets on every request (jahia-store, SUPPORT-687). */
const EDGE_HEADER = "X-Jahia-Edge";

/** Value of {@link EDGE_HEADER} for a request that came through the public CDN. */
const PUBLIC_EDGE = "public";

/** `j:templateName` of the page template that hosts a sign-in component, with no store chrome. */
export const LOGIN_TEMPLATE_NAME = "login";

/**
 * Whether `templateName` (the `j:templateName` of a page) is the template of a sign-in page. The
 * header navigation skips such a page: a visitor reaches it from the sign-in entry of the header.
 */
export function isSignInTemplate(templateName: string): boolean {
  return templateName === LOGIN_TEMPLATE_NAME;
}

export interface SignInTarget {
  /**
   * `form`: the header posts the credentials to Jahia's login servlet.
   * `link`: the header links to a sign-in page, which runs the whole flow (password, then the
   * second factor).
   */
  mode: "form" | "link";
  /**
   * The form action, or the link target. The form action is the servlet path, which Jahia names
   * with no context path. The link target is complete: see {@link signInUrl}.
   */
  url: string;
}

/** The part of the request that {@link isPublicEdge} reads. */
interface HeaderSource {
  getHeader(name: string): string | null;
}

/**
 * Whether the request came through the public CDN, where sign-in is never offered.
 *
 * A view may branch on this because `EdgeOriginCacheKeyPartGenerator` (jahia-store) puts the same
 * distinction into every fragment cache key. The comparison ignores case, like that class does.
 * No header means no proxy in front (local development, CI): not public.
 */
export function isPublicEdge(request: HeaderSource): boolean {
  return (request.getHeader(EDGE_HEADER) || "").toLowerCase() === PUBLIC_EDGE;
}

/** Code of the space. Every C0 control character has a lower code. */
const SPACE_CODE = 0x20;

/** Code of the DEL control character. */
const DELETE_CODE = 0x7f;

/**
 * Whether `url` holds a space or a control character. A browser removes a tab and a line break
 * from a URL before it reads it, so a check of the first characters must not meet them.
 */
function hasSpaceOrControl(url: string): boolean {
  for (let index = 0; index < url.length; index++) {
    const code = url.charCodeAt(index);
    if (code <= SPACE_CODE || code === DELETE_CODE) return true;
  }
  return false;
}

/**
 * Whether the header may link to `url`: a path of this server, or an http(s) URL (a login URL
 * provider may supply a sign-in portal on another host). A protocol-relative URL (`//host`, and
 * `/\host`, which browsers read the same way) and any other scheme are refused. So is a URL that
 * holds a space or a control character: without its tab, `/<tab>/host` is `//host`. The providers
 * of Jahia's own modules never supply one; this guards the href against a provider that does.
 */
function isLinkable(url: string): boolean {
  if (hasSpaceOrControl(url)) return false;
  if (/^https?:\/\//i.test(url)) return true;
  return url.startsWith("/") && !url.startsWith("//") && !url.startsWith("/\\");
}

/**
 * `url` with its return address set to `target`, or removed when `target` is empty.
 *
 * Written on strings because the server-side engine (GraalJS) does not guarantee `URL` and
 * `URLSearchParams`. The other parameters keep their order, and a fragment stays last.
 */
export function withRedirect(url: string, target: string): string {
  const hashAt = url.indexOf("#");
  const hash = hashAt === -1 ? "" : url.slice(hashAt);
  const beforeHash = hashAt === -1 ? url : url.slice(0, hashAt);
  const queryAt = beforeHash.indexOf("?");
  const path = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt);
  const query = queryAt === -1 ? "" : beforeHash.slice(queryAt + 1);

  const kept = query
    .split("&")
    .filter((param) => param !== "" && param !== REDIRECT_PARAM && !param.startsWith(`${REDIRECT_PARAM}=`));
  const params = target ? [...kept, `${REDIRECT_PARAM}=${encodeURIComponent(target)}`] : kept;

  return path + (params.length > 0 ? `?${params.join("&")}` : "") + hash;
}

/**
 * Chooses how the header offers sign-in, from the login URL that Jahia resolved for this request.
 *
 * Jahia answers with its own login servlet unless a login URL provider supplies a page, as the
 * `mfa-factors-extensions` module does. A provided page means the password alone must not sign
 * anyone in: that module refuses a credential POST to the servlet once a factor is enforced. So
 * the header then links to the page and leaves the whole flow to it. A login URL that the header
 * cannot link to (see `isLinkable`) falls back to the form on the servlet.
 *
 * @param loginUrl `renderContext.getURLGenerator().getLogin()`
 * @param redirect the page to return to after sign-in. It replaces the return address of the
 *   provider: the header is cached chrome, and the provider builds its own from the request that
 *   filled the cache, query string included.
 */
export function signInTarget(loginUrl: string, redirect: string): SignInTarget {
  // Jahia names its servlet with no context path, so only the exact path is the servlet.
  const path = loginUrl.split(/[?#]/, 1)[0];
  if (path === LOGIN_SERVLET_PATH) {
    return { mode: "form", url: loginUrl };
  }
  if (!isLinkable(loginUrl)) {
    return { mode: "form", url: LOGIN_SERVLET_PATH };
  }
  return { mode: "link", url: withRedirect(loginUrl, redirect) };
}

/**
 * The form action or the href for `target`.
 *
 * Jahia names its login servlet with no context path, so the form action needs one. Jahia
 * redirects to the URL of a login URL provider as it is (`ErrorServlet`, and the login gate of
 * `mfa-factors-extensions`), so that URL is already complete and a second context path breaks it.
 *
 * @param withContextPath adds the context path of the server to a path (`buildEndpointUrl`)
 */
export function signInUrl(target: SignInTarget, withContextPath: (path: string) => string): string {
  return target.mode === "form" ? withContextPath(target.url) : target.url;
}
