import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { PUBLIC_PAGES } from "@/lib/integration-target";

interface HeaderRule {
  source: string;
  headers: { key: string; value: string }[];
}

interface FirebaseConfig {
  hosting: {
    public: string;
    cleanUrls: boolean;
    trailingSlash: boolean;
    headers: HeaderRule[];
  };
}

const RAW = readFileSync(
  fileURLToPath(new URL("../firebase.json", import.meta.url)),
  "utf8",
);
const config = JSON.parse(RAW) as FirebaseConfig;

/** The Cache-Control value a rule with this source sets, or undefined. */
function cacheControl(source: string): string | undefined {
  const rule = config.hosting.headers.find((r) => r.source === source);
  return rule?.headers.find((h) => h.key === "Cache-Control")?.value;
}

describe("firebase.json", () => {
  it("serves the static export with clean URLs and no trailing slash", () => {
    expect(config.hosting.public).toBe("out");
    expect(config.hosting.cleanUrls).toBe(true);
    expect(config.hosting.trailingSlash).toBe(false);
  });

  it("caches the hashed static assets for a year, immutable", () => {
    expect(cacheControl("/_next/static/**")).toBe(
      "public, max-age=31536000, immutable",
    );
  });

  it("never caches version.json, which the release check reads", () => {
    expect(cacheControl("/version.json")).toBe("no-cache");
  });

  it("never caches html", () => {
    expect(cacheControl("**/*.html")).toBe("no-cache");
  });

  // cleanUrls serves a page at /about, not /about.html, and Firebase matches a
  // rule's source against the request URL before any rewrite, so the
  // **/*.html rule above never reaches the URL a visitor asks for. A page left
  // without a rule of its own falls back to Hosting's default browser cache,
  // and a page cached that way can outlive the release it was built for. The
  // page list comes from PUBLIC_PAGES, so a page added to the site without a
  // rule here fails rather than going uncached.
  it("never caches a public page at the clean URL it is served at", () => {
    for (const page of PUBLIC_PAGES) {
      expect(cacheControl(page), `no Cache-Control rule for ${page}`).toBe(
        "no-cache",
      );
    }
  });

  it("names no project, site or credential", () => {
    expect(RAW).not.toMatch(/"(site|project|projectId|target)"/);
    expect(RAW).not.toMatch(/gt-abc|AIza|token|secret/i);
  });
});
