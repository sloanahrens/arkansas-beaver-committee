import { afterEach, describe, expect, it, vi } from "vitest";

import {
  GET as GET_STATIC,
  dynamic as staticDynamic,
} from "@/app/version.json/route";
import { readVersionInfo, type VersionInfo } from "@/lib/version";

/** A full 40-character git object name. */
const FULL_SHA = "0123456789abcdef0123456789abcdef01234567";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("readVersionInfo", () => {
  it.each<[string, Record<string, string | undefined>, VersionInfo]>([
    ["unset", {}, { builtAt: null, commit: null }],
    [
      "valid",
      { GIT_SHA: FULL_SHA, NEXT_PUBLIC_BUILD_TIME: "2026-10-08T19:10:00Z" },
      { builtAt: "2026-10-08T19:10:00.000Z", commit: FULL_SHA },
    ],
    [
      "malformed sha",
      { GIT_SHA: "not-hex", NEXT_PUBLIC_BUILD_TIME: "2026-10-08T19:10:00Z" },
      { builtAt: "2026-10-08T19:10:00.000Z", commit: null },
    ],
    [
      "malformed timestamp",
      { GIT_SHA: FULL_SHA, NEXT_PUBLIC_BUILD_TIME: "yesterday" },
      { builtAt: null, commit: FULL_SHA },
    ],
  ])("%s", (_name, env, expected) => {
    expect(readVersionInfo(env)).toEqual(expected);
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
