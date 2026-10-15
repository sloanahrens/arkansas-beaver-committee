import { afterEach, describe, expect, it, vi } from "vitest";

import { SmokeTargetError, readSmokeTarget } from "@/lib/smoke-target";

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
