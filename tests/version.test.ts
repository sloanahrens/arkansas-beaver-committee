import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, dynamic } from "@/app/api/version/route";
import {
  GET as GET_STATIC,
  dynamic as staticDynamic,
} from "@/app/version.json/route";

/** The four the route is allowed to read, and nothing besides. */
const VERSION_KEYS = ["builtAt", "commit", "deployedAt", "revision"];

/** A full 40-character git object name. */
const FULL_SHA = "0123456789abcdef0123456789abcdef01234567";

async function versionBody(): Promise<Record<string, unknown>> {
  const response = await GET();
  return (await response.json()) as Record<string, unknown>;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/version", () => {
  it("answers 200 with JSON", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
  });

  it("reports each value the deployment left in the environment", async () => {
    vi.stubEnv("NEXT_PUBLIC_BUILD_TIME", "2026-10-08T19:10:00Z");
    vi.stubEnv("DEPLOYED_AT", "2026-10-09T00:14:30Z");
    vi.stubEnv("GIT_SHA", FULL_SHA);
    vi.stubEnv("K_REVISION", "arkansas-beaver-committee-00007-abc");

    expect(await versionBody()).toEqual({
      builtAt: "2026-10-08T19:10:00.000Z",
      deployedAt: "2026-10-09T00:14:30.000Z",
      commit: FULL_SHA,
      revision: "arkansas-beaver-committee-00007-abc",
    });
  });

  it("returns a full 40-character GIT_SHA unchanged", async () => {
    vi.stubEnv("GIT_SHA", FULL_SHA);

    expect((await versionBody()).commit).toBe(FULL_SHA);
  });

  it("is null for a value the environment does not have", async () => {
    vi.stubEnv("NEXT_PUBLIC_BUILD_TIME", undefined);
    vi.stubEnv("DEPLOYED_AT", undefined);
    vi.stubEnv("GIT_SHA", undefined);
    vi.stubEnv("K_REVISION", undefined);

    expect(await versionBody()).toEqual({
      builtAt: null,
      deployedAt: null,
      commit: null,
      revision: null,
    });
  });

  it("is null for a value that is not shaped like what it claims to be", async () => {
    vi.stubEnv("NEXT_PUBLIC_BUILD_TIME", "");
    vi.stubEnv("DEPLOYED_AT", "garbage");
    vi.stubEnv("GIT_SHA", "not-hex");
    vi.stubEnv("K_REVISION", "Arkansas Beavers/1");

    expect(await versionBody()).toEqual({
      builtAt: null,
      deployedAt: null,
      commit: null,
      revision: null,
    });
  });

  it("keeps a good value when a neighbour is unusable", async () => {
    vi.stubEnv("DEPLOYED_AT", "garbage");
    vi.stubEnv("GIT_SHA", "abc1234");
    vi.stubEnv("K_REVISION", "arkansas-beaver-committee-00007-abc");

    expect(await versionBody()).toEqual({
      builtAt: null,
      deployedAt: null,
      commit: "abc1234",
      revision: "arkansas-beaver-committee-00007-abc",
    });
  });

  it("reads no environment variable but the four it names", async () => {
    // A secret of any name, including one that looks like a version variable,
    // has no route into this response.
    vi.stubEnv("DEPLOYED_AT", "2026-10-09T00:14:30Z");
    vi.stubEnv("SECRET_TOKEN", "s3cr3t-do-not-echo");
    vi.stubEnv("GIT_SHA_SECRET", "s3cr3t-do-not-echo");

    const body = await versionBody();

    expect(Object.keys(body).sort()).toEqual(VERSION_KEYS);
    expect(JSON.stringify(body)).not.toContain("s3cr3t-do-not-echo");
  });

  it("answers dynamically so a running revision reports itself", () => {
    // The values come from the environment of the process answering, so the
    // route must not be prerendered at build time.
    expect(dynamic).toBe("force-dynamic");
  });
});

describe("GET /version.json (static)", () => {
  async function staticBody(): Promise<Record<string, unknown>> {
    return (await (await GET_STATIC()).json()) as Record<string, unknown>;
  }

  it("is prerendered at build time", () => {
    expect(staticDynamic).toBe("force-static");
  });

  it("has commit null when GIT_SHA is unset", async () => {
    vi.stubEnv("GIT_SHA", undefined);
    vi.stubEnv("NEXT_PUBLIC_BUILD_TIME", undefined);

    expect(await staticBody()).toEqual({ commit: null, builtAt: null });
  });

  it("carries a set 40-hex GIT_SHA and the build time", async () => {
    vi.stubEnv("GIT_SHA", FULL_SHA);
    vi.stubEnv("NEXT_PUBLIC_BUILD_TIME", "2026-10-08T19:10:00Z");

    expect(await staticBody()).toEqual({
      commit: FULL_SHA,
      builtAt: "2026-10-08T19:10:00.000Z",
    });
  });

  it("is null for a GIT_SHA that is not a commit id", async () => {
    vi.stubEnv("GIT_SHA", "not-hex");

    expect((await staticBody()).commit).toBeNull();
  });

  it("answers only commit and builtAt, whatever else is in the environment", async () => {
    vi.stubEnv("DEPLOYED_AT", "2026-10-09T00:14:30Z");
    vi.stubEnv("K_REVISION", "arkansas-beaver-committee-00007-abc");
    vi.stubEnv("SECRET_TOKEN", "s3cr3t-do-not-echo");

    const body = await staticBody();

    expect(Object.keys(body).sort()).toEqual(["builtAt", "commit"]);
    expect(JSON.stringify(body)).not.toContain("s3cr3t-do-not-echo");
  });
});
