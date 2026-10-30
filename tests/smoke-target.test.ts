import { afterEach, describe, expect, it, vi } from "vitest";

import {
  SmokeTargetError,
  healthVerdict,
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

    expect(readSmokeTarget()).toEqual({ baseUrl: SERVICE_URL });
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

/** A probe over fixed answers; a path with none gets no answer at all. */
function probeOf(answers: Record<string, { status: number; body?: string }>): Probe {
  return async (path) => {
    const answer = answers[path];
    return answer ? new Response(answer.body ?? "", { status: answer.status }) : null;
  };
}

describe("healthVerdict", () => {
  const healthy = { status: 200, body: '{"status":"healthy"}' };

  it("passes a deployment with only /api/health", async () => {
    expect(await healthVerdict(probeOf({ "/api/health": healthy }))).toEqual({
      ok: true,
      reason: "",
    });
  });

  it("passes a deployment with only /version.json", async () => {
    const verdict = await healthVerdict(
      probeOf({ "/api/health": { status: 404 }, "/version.json": { status: 200 } })
    );

    expect(verdict.ok).toBe(true);
  });

  it("fails a deployment with neither, saying what each answered", async () => {
    const verdict = await healthVerdict(
      probeOf({ "/api/health": { status: 404 } })
    );

    expect(verdict).toEqual({
      ok: false,
      reason:
        "neither health signal answered: /api/health 404, /version.json no answer",
    });
  });

  it("does not let /version.json cover for a health path that is not healthy", async () => {
    // A container serves both routes; a sick one must not pass on the second.
    const verdict = await healthVerdict(
      probeOf({
        "/api/health": { status: 200, body: '{"status":"degraded"}' },
        "/version.json": { status: 200 },
      })
    );

    expect(verdict.ok).toBe(false);
    expect(verdict.reason).toContain("did not report a healthy status");
  });

  it("falls back to /version.json when /api/health answers an error", async () => {
    const verdict = await healthVerdict(
      probeOf({ "/api/health": { status: 500 }, "/version.json": { status: 200 } })
    );

    expect(verdict.ok).toBe(true);
  });
});
