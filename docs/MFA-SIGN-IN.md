# Sign-in page and multi-factor authentication

The template set can send sign-in to a dedicated page, so that a store can require a second
factor such as a TOTP code. This file states what the template set provides, and how to set up
the sign-in page with the `mfa-factors-*` modules.

## What the template set provides

- A page template, **Store page (sign-in, no header or footer)**, with the name `login`. The
  template renders the HTML document and one `main` area, and no store header, footer or heading.
- A header that selects its sign-in entry from the login URL that Jahia resolves for the request.

The header has two modes.

| Jahia resolves the login URL to | The header shows |
| --- | --- |
| Its own login servlet, `/cms/login`. This is the case when no module supplies a sign-in page. | The sign-in form, which posts the username and the password to the servlet. |
| A sign-in page that a login URL provider supplies. | A link to that page. The link carries the current page in its `redirect` parameter. |

A store with no sign-in page keeps the form, so this change needs no action on such a store.

The header does not list a page on the `login` template in the navigation.

## Why the sign-in page needs its own template

A sign-in component such as `totpui:authentication` renders its own `<header>`, `<main>` and
level-1 heading. The default template puts the content of the page inside the `<main>` of the
store, next to a level-1 heading of the store. The result has two `main` landmarks and two
level-1 headings, which fails the accessibility target of this module.

The `login` template renders no `<main>` and no `<h1>` around the area, so the component in the
area provides both. Put one sign-in component in the area, and no other content.

## Requirements

- Jahia 8.2.3 or later.
- The `user-password-authentication-api` module.
- The `mfa-factors-extensions` and `mfa-factors-totp` modules. The first one supplies the sign-in
  page to Jahia, as a login URL provider.
- The `mfa-factors-login-ui` module, enabled on the site of the store. It defines the
  `totpui:authentication` component. It is a JavaScript module: the Jahia store publishes its
  package, a `.tgz` file, and the Jahia Nexus does not. In a provisioning script, put the prefix
  `js:` before the URL of the package. Without the prefix, Jahia refuses the file as an invalid
  module and the provisioning call still answers 200.

The README of [`Jahia/mfa-community-parent`](https://github.com/Jahia/mfa-community-parent)
describes each configuration key that this file names.

## Set up the sign-in page

Do these steps in this order. The last step is the one that makes the second factor mandatory.

1. On a store with a public edge, make the reverse proxy refuse the sign-in requests of the
   public edge. The section [Requests from the public edge](#requests-from-the-public-edge)
   states which requests. Do this step before the next one, because the installation of the
   modules opens these requests.
2. Install the four modules, and enable `mfa-factors-login-ui` on the site of the store.
3. In jContent, create a page on the template **Store page (sign-in, no header or footer)**.
   This file uses the path `/sites/<siteKey>/home/login`.
4. Add the **TOTP Authentication Component** to the `main` area of the page.
5. Publish the page.
6. Open the page in a private browser window. The page must show the sign-in form to a visitor
   who is not signed in.
7. Set the configuration of the next section, except `enforcedFactors`. This includes the file
   of the site, which enables TOTP on the site of the store.
8. Flush the HTML cache in the server administration.
9. Open the store in a private browser window. The header must show a link to the sign-in page,
   and the link must return to the store after sign-in.
10. Set `enforcedFactors=totp`.

## Configuration

The configuration files are in the `etc` folder of Karaf.

`org.jahia.modules.upa.cfg`:

```properties
loginUrl=
mfaEnabledFactors=totp
```

Leave `loginUrl` empty in this file. A value here starts a second login URL provider, which
competes with the provider of `mfa-factors-extensions`.

`org.jahia.modules.mfa.extensions.site-<siteKey>.cfg`:

```properties
siteKey=<siteKey>
totp.enabled=true
```

The page **MFA Community → Two-factor authentication** of the site administration writes this
file. `mfa-factors-extensions` redirects
`/cms/login` to the sign-in page only when a site has the enforced factor enabled, so set this
file before `enforcedFactors`.

`org.jahia.modules.mfa.extensions.cfg`:

```properties
loginUrl=/sites/<siteKey>/home/login.html
enforcedFactors=totp
graceDays=0
```

This file sets `loginUrl` for the whole platform, which fits a platform that hosts one store.
A request to `/cms/login` names no site, so a `loginUrl` that is set only for the site does not
always apply to it. `mfa-factors-extensions` then answers 403 where it could redirect to the
sign-in page.

Jahia redirects to the value of `loginUrl` as it is, and the header links to it as it is. On a
server that runs under a context path, start the value with that context path.

With `enforcedFactors=totp`, `mfa-factors-extensions` refuses a password that arrives with no
second factor. This applies to a POST to `/cms/login` and to an `Authorization: Basic` header on
every endpoint. A client that is not a browser must use a personal API token.

Jahia caches the header with each page, and the cache does not follow the login URL. After a
change of `loginUrl`, flush the HTML cache in the server administration. Until the flush, a
cached page can still show the sign-in entry of the previous configuration.

A user who has no authenticator enrolls on the sign-in page at the first sign-in after
`graceDays`.

## Requests from the public edge

`jahia-store` serves every request that the reverse proxy marks with `X-Jahia-Edge: public` as a
guest. For such a request, the header shows no sign-in entry, and the `login` template shows a
notice in place of the sign-in component.

These two rules only change what the page shows. The sign-in component sends its requests to
`/modules/graphql`, as `upa` mutations. The first one, `upa { mfaInitiate }`, checks a username
and a password, and its answer tells whether the password is right.

A reverse proxy that refuses `/cms/login` for the public edge does not refuse these requests,
and the storefront needs `/modules/graphql` on the public edge. The `upa` mutations exist as
soon as `user-password-authentication-api` is installed. So the reverse proxy must also refuse,
for the public edge, each request to `/modules/graphql` that names the `upa` field. Without this
rule, anyone on the internet can test passwords against the accounts of the store.

This rule belongs to the configuration of the reverse proxy, which this module does not ship.

## Check the result

| Check | Expected result |
| --- | --- |
| Open the store when signed out, from the trusted network. | The header shows a sign-in link, and no form. |
| Read the navigation of the header. | The navigation does not list the sign-in page. |
| Follow the link from a module page and sign in. | The browser returns to the same module page. |
| Sign in with a user who has no authenticator. | The sign-in page shows the enrollment steps. |
| Open `/cms/login` in a private browser window. | Jahia redirects to the sign-in page. |
| Send a POST with a valid username and password to `/cms/login`. | Jahia redirects to the sign-in page and opens no session. |
| Open the sign-in page with the header `X-Jahia-Edge: public`. | The page shows the notice, and no form. |
| From the internet, send a `upa { mfaInitiate }` mutation to `/modules/graphql`. | The reverse proxy refuses the request. |

The Cypress spec `43-mfaSignIn.cy.ts` runs these checks on a test site, with an ordinary user. It
does not run the last check, because its test stack has no reverse proxy. The spec is in the
folder `tests/cypress/e2e` of the `jahia-store` repository.
