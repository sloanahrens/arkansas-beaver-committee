import { afterEach, describe, expect, it, vi } from "vitest";

import {
  IntegrationTargetError,
  PUBLIC_PAGES,
  describeRequestFailure,
  isSameCommit,
  readIntegrationTarget,
  staticPageProblems,
  staticVersionProblems,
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
    { what: "no slash between them", baseUrl: base, path: "contact" },
    { what: "a slash on the path", baseUrl: base, path: "/contact" },
    { what: "a slash on the base URL", baseUrl: `${base}/`, path: "/contact" },
    { what: "a slash on both", baseUrl: `${base}/`, path: "contact" },
  ])("joins $what with exactly one slash", ({ baseUrl, path }) => {
    expect(targetUrl(baseUrl, path)).toBe(`${base}/contact`);
  });

  it("keeps a base path", () => {
    expect(targetUrl("https://example.com/staging", "/contact")).toBe(
      "https://example.com/staging/contact"
    );
  });
});

describe("describeRequestFailure", () => {
  const url = "https://abc-staging.example.run/version.json";
  const coded = (code: string, message: string) => Object.assign(new Error(message), { code });
  const aggregate = new AggregateError([coded("ETIMEDOUT", "Connect Timeout Error"), coded("ENETUNREACH", "connect ENETUNREACH 2600:1::1:443")], "all addresses failed");
  const deep = new Error("top", { cause: new Error("c1", { cause: new Error("c2", { cause: new Error("c3", { cause: new Error("c4", { cause: new Error("c5", { cause: new Error("c6") }) }) }) }) }) });

  it.each([
    { what: "a coded cause",
      error: new TypeError("fetch failed", { cause: coded("ETIMEDOUT", "Connect Timeout Error") }),
      want: `GET ${url} failed after 380 ms: fetch failed (caused by ETIMEDOUT: Connect Timeout Error)` },
    { what: "an AggregateError cause",
      error: new TypeError("fetch failed", { cause: aggregate }),
      want: `GET ${url} failed after 380 ms: fetch failed (caused by all addresses failed (caused by ETIMEDOUT: Connect Timeout Error; ENETUNREACH: connect ENETUNREACH 2600:1::1:443))` },
    { what: "an AggregateError with no message of its own",
      error: new TypeError("fetch failed", { cause: new AggregateError([coded("ETIMEDOUT", "Connect Timeout Error")]) }),
      want: `GET ${url} failed after 380 ms: fetch failed (caused by ETIMEDOUT: Connect Timeout Error)` },
    { what: "a cause chain past five levels",
      error: deep,
      want: `GET ${url} failed after 380 ms: top (caused by c1 (caused by c2 (caused by c3 (caused by c4 (caused by c5)))))` },
    { what: "a TimeoutError",
      error: new DOMException("The operation was aborted due to timeout", "TimeoutError"),
      want: `GET ${url} got no answer within 15 s: The operation was aborted due to timeout` },
    { what: "a value that is not an Error", error: "boom", want: `GET ${url} failed after 380 ms: boom` },
  ])("describes $what", ({ error, want }) => {
    expect(describeRequestFailure(url, 380, error)).toBe(want);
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

/** A fake deployment: the status and body each path answers, 404 otherwise. */
function fakeSite(
  answers: Record<string, { status: number; body?: string }>
): (path: string) => Promise<Response> {
  return async (path) => {
    const answer = answers[path] ?? { status: 404 };
    return new Response(answer.body ?? "", { status: answer.status });
  };
}

describe("staticVersionProblems", () => {
  const commitFile = (commit: string) => ({
    status: 200,
    body: JSON.stringify({ commit, builtAt: "2026-10-30T00:00:00Z" }),
  });

  it("finds nothing wrong when version.json reports the commit", async () => {
    const get = fakeSite({ "/version.json": commitFile(FULL_SHA) });

    expect(await staticVersionProblems(get, FULL_SHA)).toEqual([]);
  });

  it("accepts a short sha the build baked against the run's full commit", async () => {
    const get = fakeSite({ "/version.json": commitFile(FULL_SHA.slice(0, 12)) });

    expect(await staticVersionProblems(get, FULL_SHA)).toEqual([]);
  });

  it("names both commits when version.json reports another", async () => {
    const other = "a".repeat(40);
    const get = fakeSite({ "/version.json": commitFile(other) });

    expect(await staticVersionProblems(get, FULL_SHA)).toEqual([
      `the deployment reports ${other}, this run deployed ${FULL_SHA}`,
    ]);
  });

  it("fails when version.json is missing", async () => {
    const get = fakeSite({});

    expect(await staticVersionProblems(get, FULL_SHA)).toEqual([
      "GET /version.json answered 404, want 200",
    ]);
  });

  it("fails when version.json is not JSON or carries no commit", async () => {
    expect(
      await staticVersionProblems(
        fakeSite({ "/version.json": { status: 200, body: "<html>" } }),
        FULL_SHA
      )
    ).toEqual(["/version.json is not JSON"]);
    expect(
      await staticVersionProblems(
        fakeSite({ "/version.json": { status: 200, body: "{}" } }),
        FULL_SHA
      )
    ).toEqual(["/version.json carries no commit string"]);
  });

  it("asks only that the file answers when the run names no commit", async () => {
    const get = fakeSite({ "/version.json": { status: 200, body: "{}" } });

    expect(await staticVersionProblems(get, null)).toEqual([]);
  });
});

describe("staticPageProblems", () => {
  const base = "https://abc-staging.example.run";

  it("finds nothing wrong when every public page answers 200", async () => {
    const answers = Object.fromEntries(
      PUBLIC_PAGES.map((path) => [path, { status: 200 }])
    );

    expect(await staticPageProblems(base, fakeSite(answers))).toEqual([]);
  });

  it("names the URL of a page that answers 404", async () => {
    const answers = Object.fromEntries(
      PUBLIC_PAGES.map((path) => [path, { status: path === "/donate" ? 404 : 200 }])
    );

    expect(await staticPageProblems(base, fakeSite(answers))).toEqual([
      `GET ${base}/donate answered 404`,
    ]);
  });
});
