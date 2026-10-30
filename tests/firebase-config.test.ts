import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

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

  it("names no project, site or credential", () => {
    expect(RAW).not.toMatch(/"(site|project|projectId|target)"/);
    expect(RAW).not.toMatch(/gt-abc|AIza|token|secret/i);
  });
});
