import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { readIntegrationTarget } from "@/lib/integration-target";

/**
 * What the Makefile promises its callers. The staging workflow's integration
 * job runs `make integration` in a checkout it has installed nothing in, so
 * what that target expands to is the contract, and `make -n` reads it without
 * installing anything.
 */

/** The repository root, where the workflow's Makefile lives. */
const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** The two variables the tier reads, which no test here supplies. */
const TIER_VARS = ["STAGING_URL", "EXPECT_SHA"];

/** The deployment the plans below are made for. */
const TIER_URL = "https://x.example";

/**
 * This process's environment, minus the tier's variables: a run under test
 * gets what it is handed, and not what the developer's shell happened to hold.
 */
function makeEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const name of TIER_VARS) delete env[name];
  return env;
}

/** Run make, and give back its exit status with everything it printed. */
function make(
  args: string[],
  cwd: string = ROOT
): { status: number | null; output: string } {
  const result = spawnSync("make", args, { cwd, env: makeEnv(), encoding: "utf8" });
  if (result.error) throw result.error;
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

/**
 * The recipes `make -n` plans for a target, one entry per printed line and in
 * the order make would run them: the order is the part worth reading.
 */
function plan(target: string, ...assignments: string[]): string[] {
  const { status, output } = make(["-n", target, ...assignments]);
  expect(status).toBe(0);
  return output.split("\n").map((line) => line.trim());
}

/** The index of the first planned line the predicate accepts, or -1. */
function where(lines: string[], accepts: (line: string) => boolean): number {
  return lines.findIndex(accepts);
}

/** The tier's message for a run that names no deployment, read from the tier. */
function missingUrlMessage(): string {
  try {
    readIntegrationTarget({});
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("readIntegrationTarget accepted a run with no STAGING_URL");
}

describe("the integration target", () => {
  it("names ci-install, so it installs for the checkout it is run in", () => {
    const makefile = readFileSync(join(ROOT, "Makefile"), "utf8");

    expect(makefile).toMatch(/^integration:[^\n]*\bci-install\b/m);
  });

  it("checks the URL, then installs, then runs the tests", () => {
    const lines = plan("integration", `STAGING_URL=${TIER_URL}`);
    const check = where(lines, (line) => line.startsWith("if [ -z"));
    const install = lines.indexOf("npm ci");
    const tests = where(lines, (line) => line.startsWith(`STAGING_URL="${TIER_URL}"`));

    // A mistyped command has to fail on the URL in a second, rather than after
    // npm ci; and the install has to come before the tests, because the
    // checkout the workflow runs this in has no node_modules at all.
    expect(check).toBeGreaterThan(-1);
    expect(install).toBeGreaterThan(-1);
    expect(tests).toBeGreaterThan(-1);
    expect(check).toBeLessThan(install);
    expect(install).toBeLessThan(tests);
  });

  it("fails with the tier's own message, and does not install first", () => {
    // In a directory holding the Makefile and nothing else, so that the check
    // answering is the target's own: were the install to run instead, it would
    // fail on the missing package.json, which is not what a red job's reader
    // needs to be told.
    const dir = mkdtempSync(join(tmpdir(), "makefile-targets-"));
    try {
      writeFileSync(join(dir, "Makefile"), readFileSync(join(ROOT, "Makefile")));

      const { status, output } = make(["integration"], dir);

      expect(status).not.toBe(0);
      expect(output).toContain(missingUrlMessage());
      expect(output).not.toContain("npm ci");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the gate", () => {
  it("does not run the integration tier", () => {
    // The tier needs a deployment to point at and the gate runs with no
    // network, so the two must not meet.
    const lines = plan("gate");

    expect(lines.join("\n")).not.toContain("test:integration");
    expect(lines.join("\n")).not.toContain("integration-url-check");
  });
});

describe("the deploy-check target", () => {
  it("runs the deploy module's own two commands", () => {
    // The deploy program is a Go module of its own, and this target is the
    // command a bead gated on it is verified with: what it plans has to be
    // the module's own `go test` and `go vet`, in the module's own directory.
    const lines = plan("deploy-check");

    expect(lines).toContain("cd deploy && go test ./... && go vet ./...");
  });

  it("is not run by the gate", () => {
    // `make gate` is Node-only and has to keep working where no Go toolchain
    // is installed, so the module's checks stay out of it.
    const lines = plan("gate").join("\n");

    expect(lines).not.toContain("go test");
    expect(lines).not.toContain("go vet");
    expect(lines).not.toContain("deploy-check");
  });
});
