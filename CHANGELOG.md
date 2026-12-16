# Changelog

## Unreleased

### Changed

- **Where to create issues.** The module page labels the author URL *Where to create issues*, and no longer
  *Developer website*. The module editor labels its field the same way, in English and French. The field tells
  a visitor where to report a problem, such as Jahia Support or the GitHub issues of the module.

## 5.2.0 (2026-12-16)

**Requires `jahia-store` 5.3.0**, which defines the module status types. The template set declares the
dependency `jahia-store=[5.3,6)`.

### Added

- **Statuses as content.** The Status filter, the status badge, the module editor and the Information rail
  read the module statuses of the store, in *contents/module-statuses*, and show their titles. A status that
  an administrator edits in jContent shows once it is published, with no release. A new store gets five
  statuses, with English and French texts, from the import of the template set.
- **Statuses of an existing store.** When this version starts, it gives the same statuses to each store that
  has none, and publishes them. A store that has *contents/module-statuses* keeps it as it is, and no module
  changes its status. Jahia runs this once. If its log then shows an error about the module statuses, follow
  the steps of the changelog of `jahia-store` 5.3.0.
- **Community (reviewed) status**, with an accent badge and a medal icon.
- **Status definitions.** The status list shows the title and the rich-text definition of each status, in
  order. An editor shows it on any page with a Content reference to *contents/module-statuses*, added in the
  page builder. A new store gets a *Module statuses* page that holds that reference. The status tooltips link
  to the page of the reference. An existing store gets these links once an administrator adds the reference
  to a page and publishes the page.
- **Status order.** The Status filter lists the statuses in the order of *contents/module-statuses*, as the
  module editor and the *Module statuses* page do, and no longer by title. An administrator changes that order
  in jContent. A new store gets Supported, Community (reviewed), Community, Labs and Legacy, in that order.
- **Status tooltips.** The short definition of a status is rich text. The status badge of a module page and
  each status of the Status filter show it in a tooltip, with its links. The Status label of the filter has a
  tooltip that links to the *Module statuses* page. A tooltip shows on hover, focus or tap, a visitor can move
  the pointer onto it, and Escape closes it. A link to `#status-<name>`, such as `#status-supported`, leads to
  the section of that status on the *Module statuses* page of the store, and shows as text in a store with no
  such page. Each short definition of the import links to its own section that way. The status badge is no
  longer a link.
- **Sign-in page for multi-factor authentication.** A new page template, *Store page (sign-in, no header or
  footer)*, hosts a sign-in component that brings its own landmarks, such as the one of `mfa-factors-login-ui`.
  When a login URL provider supplies a sign-in page, the header links to that page in place of its sign-in
  form, and returns to the current page after sign-in. A store with no sign-in page keeps the form. A request
  from the public edge gets a notice on the sign-in page in place of the component. The sign-in control of
  the header is now 44 px tall, the target size of WCAG 2.2 level AAA.
  [docs/MFA-SIGN-IN.md](./docs/MFA-SIGN-IN.md) gives the setup.

### Security

- DOMPurify, which cleans the rich text of the module editor in the browser before it is saved, is
  updated to 3.5.1. The open Dependabot alerts are resolved.

## 5.1.0 (2026-11-18)

**Requires `jahia-store` 5.2.0**, which defines the version security properties, the security advisories
and the published-only rules this version relies on.

### Added

- **Security fixes on module versions.** Module owners can flag a version as containing security fixes,
  with a severity, references (JSA, CVE or GHSA ids) and a note, from the version editor. The store
  publishes these flags in its security updates feed, which Jahia instances read to warn their
  administrators.
- **Security advisories folder.** New store sites get the `contents/security-advisories` folder, where
  store administrators write the security advisories of the store.

### Fixed

- The version security editor accepts JSA references with a numeric suffix.
- Accessibility: the accessible name of the language toggle contains its visible text (WCAG 2.5.3).

### Security

- **JSTORE-SEC-012: SVG and HTML are never accepted as module media.** An SVG or HTML file stored as a
  module icon or screenshot is served from the store's origin, where it can run script when a visitor
  opens it. The icon and screenshot uploads now refuse such a file before uploading it:
  - The file picker offers only PNG, JPEG, GIF and WebP images.
  - A picked file is refused when its extension (`.svg`, `.svgz`, `.html`, `.htm`, `.xhtml`, `.xht`,
    `.shtml`) or its type names SVG or HTML, or when its first 512 bytes contain `<svg`, `<!doctype html`,
    `<html` or `<script`. Any other file must be a PNG, JPEG, GIF or WebP image by its content.
  - The error message says that SVG and HTML files are not accepted and lists the accepted formats, in
    English and French. The refused file is cleared, and the file input is marked invalid and linked to
    the message for assistive technologies.
  - The storefront never links an SVG or HTML file as a module icon or screenshot, even one stored
    before this version.

  The `jahia-store` module applies the same rule on the server and removes such files, in the edit and
  the live workspace.

  **What to do:** deploy this version with the `jahia-store` version that has the JSTORE-SEC-012 fix.
  Module owners who use an SVG icon or screenshot must upload a PNG, JPEG, GIF or WebP image instead.
- The open Dependabot security alerts of the build and test dependencies are resolved.
