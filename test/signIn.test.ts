import { describe, expect, it } from "vitest";
import {
  isPublicEdge,
  isSignInTemplate,
  signInTarget,
  signInUrl,
  withRedirect,
} from "../src/components/chrome/signIn";

const PAGE = "/sites/store/home.html";

describe("signInTarget", () => {
  it("keeps the header form when Jahia answers with its own login servlet", () => {
    // Arrange
    const loginUrl = "/cms/login";

    // Act
    const target = signInTarget(loginUrl, PAGE);

    // Assert
    expect(target).toEqual({ mode: "form", url: "/cms/login" });
  });

  it("keeps the header form when the login servlet carries a query string", () => {
    expect(signInTarget("/cms/login?site=store", PAGE)).toEqual({ mode: "form", url: "/cms/login?site=store" });
  });

  it("links to the sign-in page when a login URL provider supplies one", () => {
    const target = signInTarget("/sites/store/login.html", PAGE);

    expect(target).toEqual({
      mode: "link",
      url: "/sites/store/login.html?redirect=%2Fsites%2Fstore%2Fhome.html",
    });
  });

  it("replaces the return address of the provider with the rendered page", () => {
    // The header is cached chrome: the provider computes its return address from the request that
    // filled the cache, which can carry another visitor's query string.
    const fromProvider = "/sites/store/login.html?redirect=%2Fsites%2Fstore%2Fhome.html%3Fsrc_terms%3Dforms";

    const target = signInTarget(fromProvider, PAGE);

    expect(target.url).toBe("/sites/store/login.html?redirect=%2Fsites%2Fstore%2Fhome.html");
  });

  it("does not take a page whose path ends like the login servlet for the servlet", () => {
    // Jahia names its servlet with no context path, so only the exact path is the servlet. Taking
    // such a page for it would bring back the form, whose POST a sign-in page exists to replace.
    expect(signInTarget("/sites/store/cms/login.html", PAGE).mode).toBe("link");
    expect(signInTarget("/sites/store/my-cms/login", PAGE).mode).toBe("link");
    expect(signInTarget("/store/cms/login", PAGE).mode).toBe("link");
  });

  it("links to a sign-in page on another host", () => {
    expect(signInTarget("https://sso.example.com/login", PAGE)).toEqual({
      mode: "link",
      url: "https://sso.example.com/login?redirect=%2Fsites%2Fstore%2Fhome.html",
    });
    expect(signInTarget("HTTP://sso.example.com/login", PAGE).mode).toBe("link");
  });

  it("links to the sign-in page with no return address when there is none", () => {
    expect(signInTarget("/sites/store/login.html?redirect=%2Fold", "")).toEqual({
      mode: "link",
      url: "/sites/store/login.html",
    });
  });

  it.each(["//evil.example/login", "/\\evil.example/login", "javascript:alert(1)", "data:text/html,x", "login.html", ""])(
    "falls back to the header form for the login URL %j, which the header cannot link to",
    (loginUrl) => {
      expect(signInTarget(loginUrl, PAGE)).toEqual({ mode: "form", url: "/cms/login" });
    },
  );

  // A browser removes a tab and a line break from a URL before it reads it: "/\t/host" becomes
  // "//host", which names another host.
  it.each([
    "/\t/evil.example/login",
    "/\n/evil.example/login",
    "/\r\n\\evil.example/login",
    "/sites/store/sign in.html",
    "https://sso.example.com/\tlogin",
    "/sites/store/login.html\u0000",
  ])("falls back to the header form for the login URL %j, which holds a space or a control character", (loginUrl) => {
    expect(signInTarget(loginUrl, PAGE)).toEqual({ mode: "form", url: "/cms/login" });
  });
});

describe("signInUrl", () => {
  // Stands for buildEndpointUrl on a server that runs under the context path "/jahia".
  const withContextPath = (path: string) => `/jahia${path}`;

  it("adds the context path to the login servlet, which Jahia names without one", () => {
    expect(signInUrl({ mode: "form", url: "/cms/login" }, withContextPath)).toBe("/jahia/cms/login");
  });

  it("keeps the page of a login URL provider as it is, like the redirect of Jahia does", () => {
    // Jahia redirects to the URL of a provider unchanged, so that URL already has the context path.
    const url = "/jahia/sites/store/login.html?redirect=%2Fjahia%2Fsites%2Fstore%2Fhome.html";

    expect(signInUrl({ mode: "link", url }, withContextPath)).toBe(url);
  });

  it("keeps a sign-in page on another host as it is", () => {
    const url = "https://sso.example.com/login?redirect=%2Fsites%2Fstore%2Fhome.html";

    expect(signInUrl({ mode: "link", url }, withContextPath)).toBe(url);
  });
});

describe("isSignInTemplate", () => {
  it("is true for the template of the sign-in page, which the navigation skips", () => {
    expect(isSignInTemplate("login")).toBe(true);
  });

  it("is false for another template, and for a page that names none", () => {
    expect(isSignInTemplate("default")).toBe(false);
    expect(isSignInTemplate("Login")).toBe(false);
    expect(isSignInTemplate("")).toBe(false);
  });
});

describe("withRedirect", () => {
  it("adds the return address to a URL without a query string", () => {
    expect(withRedirect("/sites/store/login.html", PAGE)).toBe(
      "/sites/store/login.html?redirect=%2Fsites%2Fstore%2Fhome.html",
    );
  });

  it("keeps the other parameters and their order", () => {
    expect(withRedirect("/login.html?site=store&redirect=%2Fold&lang=fr", "/new")).toBe(
      "/login.html?site=store&lang=fr&redirect=%2Fnew",
    );
  });

  it("removes a return address that has no value", () => {
    expect(withRedirect("/login.html?redirect&site=store", "/new")).toBe("/login.html?site=store&redirect=%2Fnew");
  });

  it("keeps a parameter whose name only starts like the return address", () => {
    expect(withRedirect("/login.html?redirectMode=auto", "/new")).toBe(
      "/login.html?redirectMode=auto&redirect=%2Fnew",
    );
  });

  it("keeps the fragment after the query string", () => {
    expect(withRedirect("/login.html?site=store#form", "/new")).toBe("/login.html?site=store&redirect=%2Fnew#form");
  });

  it("encodes the characters that would end the parameter", () => {
    expect(withRedirect("/login.html", "/sites/store/home.html?a=1&b=2#top")).toBe(
      "/login.html?redirect=%2Fsites%2Fstore%2Fhome.html%3Fa%3D1%26b%3D2%23top",
    );
  });

  it("only removes the old return address when there is no new one", () => {
    expect(withRedirect("/login.html?redirect=%2Fold", "")).toBe("/login.html");
  });
});

describe("isPublicEdge", () => {
  const request = (value: string | null) => ({ getHeader: () => value });

  it("is true for a request that the proxy marks as public", () => {
    expect(isPublicEdge(request("public"))).toBe(true);
  });

  it("ignores the case of the header value, like the valve of jahia-store", () => {
    expect(isPublicEdge(request("PUBLIC"))).toBe(true);
  });

  it("is false for the trusted network", () => {
    expect(isPublicEdge(request("vpn"))).toBe(false);
  });

  it("is false with no proxy in front", () => {
    expect(isPublicEdge(request(null))).toBe(false);
  });
});
