# CLAUDE.md - jahia-store-template

> **Read [AGENTS.md](./AGENTS.md) first.** It contains the architecture, the hard
> engine constraints, the build/deploy/test loop, and the SonarQube setup for
> this module. This file only highlights the few things that most often trip up
> changes here.

## Must-knows before editing

- This is a **Jahia JavaScript module** (SSR React on `javascript-modules-engine`),
  not a JSP/JAR module. Build with `npm run build` → `dist/package.tgz`.
- **Don't add heavy deps that land in the SSR bundle.** `ssr.noExternal: true`
  inlines everything imported by server code into `dist/server/index.js`.
  Browser-only libs (e.g. DOMPurify) must be `await import(...)`-ed inside a
  handler/effect. No Apollo, no Moonstone (see AGENTS.md for why).
- **Authoring features hit the GraphQL permission wall.** Owner-only edits use
  `gqlRequest` (JCR ACLs). Write actions with a Java side (e.g. the module-JAR
  upload, `createEntryFromJar`) use the `jahia-store` Action over
  **XMLHttpRequest** (CSRF patches XHR, not `fetch`/plain `<form>` posts).
  `gqlRequest`/`fetch` to `/modules/graphql` is fine - not CSRF-gated.
- **Rendered fragments are shared between users of equal permission.** Jahia's
  cache key includes an ACL component but *not* the user, so anything you render
  that varies by **identity** rather than by permission leaks from one logged-in
  user to the next - and everything in `Layout` (all the `Header`/`Footer` chrome)
  is on that path on every page. Declare `properties: { "cache.perUser": "true" }`
  on any template/view whose output varies per user; `Page/default.server.tsx`,
  `Page/statuses.server.tsx` and `ForgeMyModulesList/default.server.tsx` are the
  three worked examples. This is
  SEC-375 / GHSA-g6wp-ghxm-mx76 - see AGENTS.md constraint 6 for the full rule and
  the trap in verifying a fix.
- **Preserve E2E selectors** when refactoring markup. The canonical list lives
  in AGENTS.md under "Preserved E2E selectors" - check it before renaming or
  dropping any `data-*` attribute, role, `.store-btn` class, or `#forge-*`/
  `#edit-*` id. The Cypress suite in `../privateappstore/tests` must stay green
  (`npx cypress run`).
- **Two tablists exist** when an owner opens the editor on a detail page: the
  detail section tabs (`aria-label="Module sections"`, DetailTabs) and the editor
  field tabs (`aria-label="Module fields"`, ModuleEditor). A bare `[role="tab"]`
  selector is ambiguous - scope by `aria-label`. Detail panels are hidden by
  default except the first; content behind a non-active tab needs a tab click in
  tests.
- **The storefront filter root is a `<div>`, NOT an `<aside>`** - a complementary
  landmark nested in `<main>` fails the axe AAA gate
  (`landmark-complementary-is-top-level`, spec 20).

## SonarQube

- Project key: `org.jahia.modules.javascript:jahia-store-template`.
- **Scan with JDK 17** (`JAVA_HOME=…graalvm-jdk-17.* mvn clean install sonar:sonar
  -Dsonar.sources=src`) - Java 11 fails the modern scanner with
  `UnsupportedClassVersionError`.
- Richtext fields use **CKEditor 5 from the deployed `richtext-ckeditor5` module**
  (federated remote, loaded at runtime by `loadCKEditor.ts`) - never bundled into
  jahia-store-template. Don't add a CKEditor/editor dependency to `package.json`.
- **The federated `.` entry ships NO CSS** (`export * from "ckeditor5"`; the
  stylesheet import lives in the remote's jContent-only `JahiaClassicEditor`). So
  the storefront editor would mount unstyled. `loadCKEditor.ts` injects the
  matching `ckeditor5.css` (vendored at `forge/vendor/ckeditor5.css`, version
  **47.6.2** - keep it in step with the deployed remote) via a dynamic `?raw`
  import (own chunk, owner-only). The Vite plugin builds emit assets only in the
  SSR pass (`emitAssets:false` client); `?url` for CSS is silently dropped - use
  `?raw`, not `?url`.

## Standing repo rules

- Commit each change immediately (`git commit -s`), staging only the files you
  changed, on a dedicated feature branch (never commit directly to `master`).
- Do not break the `moduleList.json` contract consumed by `jahia-store`.
