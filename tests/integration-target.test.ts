import { afterEach, describe, expect, it, vi } from "vitest";

import {
  IntegrationTargetError,
  isSameCommit,
  readIntegrationTarget,
  targetUrl,
} from "@/lib/integration-target";

/** The full object name of the commit these tests work with. */
const FULL_SHA = "3f2b1c9d4e5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("readIntegrationTarget", () => {
  it("reads the deployment URL and the expected commit", () => {
    const target = readIntegrationTarget({
      STAGING_URL: "https://abc-staging.example.run",
      EXPECT_SHA: FULL_SHA,
    });

    expect(target).toEqual({
      baseUrl: "https://abc-staging.example.run",
      expectedSha: FULL_SHA,
    });
  });

  it("leaves the commit null when the run did not name one", () => {
    const target = readIntegrationTarget({
      STAGING_URL: "https://abc-staging.example.run",
    });

    expect(target.expectedSha).toBeNull();
  });

  it("treats a set but empty commit as not named", () => {
    const target = readIntegrationTarget({
      STAGING_URL: "https://abc-staging.example.run",
      EXPECT_SHA: "  ",
    });

    expect(target.expectedSha).toBeNull();
  });

  it("trims the values it reads", () => {
    const target = readIntegrationTarget({
      STAGING_URL: "  https://abc-staging.example.run  ",
      EXPECT_SHA: ` ${FULL_SHA} `,
    });

    expect(target).toEqual({
      baseUrl: "https://abc-staging.example.run",
      expectedSha: FULL_SHA,
    });
  });

  it("returns the URL without a trailing slash", () => {
    expect(
      readIntegrationTarget({ STAGING_URL: "https://abc-staging.example.run/" })
        .baseUrl
    ).toBe("https://abc-staging.example.run");
  });

  it("keeps a base path, leaving its trailing slash off", () => {
    expect(
      readIntegrationTarget({
        STAGING_URL: "https://example.com/staging/",
      }).baseUrl
    ).toBe("https://example.com/staging");
  });

  it("reads the process's own environment by default", () => {
    vi.stubEnv("STAGING_URL", "https://abc-staging.example.run");
    vi.stubEnv("EXPECT_SHA", FULL_SHA);

    expect(readIntegrationTarget()).toEqual({
      baseUrl: "https://abc-staging.example.run",
      expectedSha: FULL_SHA,
    });
  });

  it("reads no environment variable but the two it names", () => {
    const target = readIntegrationTarget({
      STAGING_URL: "https://abc-staging.example.run",
      SECRET_TOKEN: "s3cr3t-do-not-echo",
      EXPECT_SHA_SECRET: "s3cr3t-do-not-echo",
    });

    expect(Object.keys(target).sort()).toEqual(["baseUrl", "expectedSha"]);
    expect(JSON.stringify(target)).not.toContain("s3cr3t-do-not-echo");
  });

  it.each([
    { what: "no variable at all", env: {} },
    { what: "an empty value", env: { STAGING_URL: "" } },
    { what: "whitespace", env: { STAGING_URL: "   " } },
  ])("refuses a run with $what", ({ env }) => {
    // The tier passing because it had nothing to test would be read as the
    // deployment being fine, so a run that names no deployment is an error.
    expect(() => readIntegrationTarget(env)).toThrow(IntegrationTargetError);
    expect(() => readIntegrationTarget(env)).toThrow(/STAGING_URL is not set/);
  });

  it("says how to run the tier when the URL is missing", () => {
    expect(() => readIntegrationTarget({})).toThrow(
      /make integration STAGING_URL=https:\/\/\.\.\./
    );
    expect(() => readIntegrationTarget({})).toThrow(
      /STAGING_URL=https:\/\/\.\.\. npm run test:integration/
    );
  });

  it.each([
    { what: "a value that is not a URL", url: "abc-staging" },
    { what: "the host without a scheme", url: "abc-staging.example.run" },
    { what: "another protocol", url: "ftp://abc-staging.example.run" },
  ])("refuses $what", ({ url }) => {
    expect(() => readIntegrationTarget({ STAGING_URL: url })).toThrow(
      IntegrationTargetError
    );
  });

  it("allows http, so the tier can run against a local server", () => {
    expect(
      readIntegrationTarget({ STAGING_URL: "http://localhost:3000" }).baseUrl
    ).toBe("http://localhost:3000");
  });
});

describe("targetUrl", () => {
  const base = "https://abc-staging.example.run";

  it.each([
    { what: "no slash between them", baseUrl: base, path: "api/health" },
    { what: "a slash on the path", baseUrl: base, path: "/api/health" },
    { what: "a slash on the base URL", baseUrl: `${base}/`, path: "/api/health" },
    { what: "a slash on both", baseUrl: `${base}/`, path: "api/health" },
  ])("joins $what with exactly one slash", ({ baseUrl, path }) => {
    expect(targetUrl(baseUrl, path)).toBe(`${base}/api/health`);
  });

  it("keeps a base path", () => {
    expect(targetUrl("https://example.com/staging", "/contact")).toBe(
      "https://example.com/staging/contact"
    );
  });
});

describe("isSameCommit", () => {
  it("matches a commit reported in full", () => {
    expect(isSameCommit(FULL_SHA, FULL_SHA)).toBe(true);
  });

  it("matches regardless of hex case", () => {
    expect(isSameCommit(FULL_SHA.toUpperCase(), FULL_SHA)).toBe(true);
  });

  it("matches a short sha the build baked against the run's full commit", () => {
    expect(isSameCommit(FULL_SHA.slice(0, 7), FULL_SHA)).toBe(true);
  });

  it("matches when the run names the shorter of the two", () => {
    expect(isSameCommit(FULL_SHA, FULL_SHA.slice(0, 12))).toBe(true);
  });

  it("does not match another commit that shares a prefix", () => {
    expect(isSameCommit("0000000", FULL_SHA)).toBe(false);
  });

  it("does not match a fragment too short to identify a commit", () => {
    expect(isSameCommit(FULL_SHA.slice(0, 6), FULL_SHA)).toBe(false);
  });

  it("does not match when the deployment reports no commit", () => {
    expect(isSameCommit("", FULL_SHA)).toBe(false);
  });
});
