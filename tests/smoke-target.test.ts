import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SmokeTargetError,
  healthVerdict,
  noAnswerReason,
  readRequestTimeoutMs,
  readSmokeTarget,
  type Probe,
} from "@/lib/smoke-target";

/** The service these tests point at. */
const SERVICE_URL = "https://abc-staging.example.run";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("readSmokeTarget", () => {
  it("reads the service URL", () => {
    expect(readSmokeTarget({ PROD_URL: SERVICE_URL })).toEqual({
      baseUrl: SERVICE_URL,
    });
  });

  it("trims the value it reads", () => {
    expect(readSmokeTarget({ PROD_URL: `  ${SERVICE_URL}  ` })).toEqual({
      baseUrl: SERVICE_URL,
    });
  });

  it("hands the URL on as the run wrote it", () => {
    // A trailing slash is not this file's business: targetUrl takes it off
    // where a path is hung on the URL, and the log lines should name the
    // service the way the run that is being read wrote it.
    expect(readSmokeTarget({ PROD_URL: `${SERVICE_URL}/` }).baseUrl).toBe(
      `${SERVICE_URL}/`,
    );
  });

  it("keeps a base path, so a service under one is checked where it lives", () => {
    expect(
      readSmokeTarget({ PROD_URL: "https://example.com/staging" }).baseUrl,
    ).toBe("https://example.com/staging");
  });

  it("reads the process's own environment by default", () => {
    vi.stubEnv("PROD_URL", SERVICE_URL);

    expect(readSmokeTarget()).toEqual({
      baseUrl: SERVICE_URL,
    });
  });

  it("fails a run that names no service, with the message that says so", () => {
    expect(() => readSmokeTarget({})).toThrow(
      /^PROD_URL is not set, so there is no service to smoke\.\n/,
    );
    expect(() => readSmokeTarget({ PROD_URL: "  " })).toThrow(SmokeTargetError);
  });

  it("fails a URL that is not a URL", () => {
    expect(() => readSmokeTarget({ PROD_URL: "abc-staging" })).toThrow(
      /^PROD_URL is not a URL: abc-staging\n/,
    );
  });

  it("fails a URL that is neither http nor https", () => {
    expect(() => readSmokeTarget({ PROD_URL: "ftp://example.com" })).toThrow(
      /^PROD_URL must be http or https, not ftp: \(ftp:\/\/example\.com\)\n/,
    );
  });
});

describe("the request timeout, read from the environment", () => {
  it("keeps the 10s default bound when the variable is unset or empty", () => {
    // The bound a real run waits, and the way its reason names it: a run that
    // sets nothing waits ten seconds per request and says so if one gets no
    // answer. Checked here as values, so nothing waits the ten seconds.
    const bound = readRequestTimeoutMs({});
    expect(bound).toBe(10_000);
    expect(noAnswerReason(bound, 1)).toBe("no answer within 10s, in 1 attempt(s)");
    expect(readRequestTimeoutMs({ SMOKE_REQUEST_TIMEOUT_MS: "" })).toBe(10_000);
  });

  it("uses a positive whole number as written", () => {
    expect(readRequestTimeoutMs({ SMOKE_REQUEST_TIMEOUT_MS: "400" })).toBe(400);
    expect(readRequestTimeoutMs({ SMOKE_REQUEST_TIMEOUT_MS: " 250 " })).toBe(250);
    // The largest delay a timer holds is still a whole number, and is used.
    expect(readRequestTimeoutMs({ SMOKE_REQUEST_TIMEOUT_MS: "2147483647" })).toBe(
      2_147_483_647
    );
  });

  it("refuses a bound no timer can hold", () => {
    // Both are a run of digits and so pass the shape check, but neither is a
    // delay: the first is past the 32-bit field a node timer keeps its delay
    // in, which fires at once instead of waiting, and the second is longer than
    // a number can hold at all. A run given either would end its first request
    // about as soon as it made it, and fail with a reason it did not earn.
    for (const value of ["2147483648", "99999999999999999999"]) {
      expect(() => readRequestTimeoutMs({ SMOKE_REQUEST_TIMEOUT_MS: value })).toThrow(
        SmokeTargetError
      );
      expect(() => readRequestTimeoutMs({ SMOKE_REQUEST_TIMEOUT_MS: value })).toThrow(
        /SMOKE_REQUEST_TIMEOUT_MS/
      );
    }
  });

  it("names a bound under a second as the fraction it is", () => {
    // A run given a short bound must say the bound it actually waited; a
    // rounded "0s" or "1s" would send its reader after the wrong thing.
    expect(noAnswerReason(400, 2)).toBe("no answer within 0.4s, in 2 attempt(s)");
  });

  it.each([
    { value: "soon", what: "text" },
    { value: "0", what: "zero" },
    { value: "-500", what: "a negative number" },
    { value: "1.5", what: "a fraction" },
  ])("refuses $what, naming the variable", ({ value }) => {
    // A run that meant to lower the bound and mistyped it must fail rather
    // than quietly wait the ten-second default it meant to avoid.
    expect(() => readRequestTimeoutMs({ SMOKE_REQUEST_TIMEOUT_MS: value })).toThrow(
      /SMOKE_REQUEST_TIMEOUT_MS/,
    );
    expect(() => readRequestTimeoutMs({ SMOKE_REQUEST_TIMEOUT_MS: value })).toThrow(
      SmokeTargetError,
    );
  });
});

/** A probe over fixed answers; a path with none gets no answer at all. */
function probeOf(answers: Record<string, { status: number; body?: string }>): Probe {
  return async (path) => {
    const answer = answers[path];
    return answer ? new Response(answer.body ?? "", { status: answer.status }) : null;
  };
}

describe("healthVerdict", () => {
  it.each([200, 201, 299])("passes a service whose /version.json answers %i", async (status) => {
    expect(await healthVerdict(probeOf({ "/version.json": { status } }))).toEqual({
      ok: true,
      reason: "",
    });
  });

  it.each([
    { what: "answers 404", answer: { status: 404 }, want: "answered 404" },
    { what: "answers 500", answer: { status: 500 }, want: "answered 500" },
    { what: "gives no answer", answer: undefined, want: "answered no answer" },
  ])("fails a service whose /version.json $what", async ({ answer, want }) => {
    const verdict = await healthVerdict(
      probeOf(answer ? { "/version.json": answer } : {}),
    );

    expect(verdict).toEqual({
      ok: false,
      reason: `the health path /version.json ${want}, not 2xx`,
    });
  });

  it("does not take a /version.json body for a health status", async () => {
    // The file carries a commit, not a health status: a 2xx is the whole signal,
    // whatever the body says.
    const verdict = await healthVerdict(
      probeOf({ "/version.json": { status: 200, body: '{"status":"degraded"}' } }),
    );

    expect(verdict.ok).toBe(true);
  });
});
