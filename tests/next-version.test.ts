import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/** The repository root; both manifests are read from the real tree. */
const ROOT = fileURLToPath(new URL("..", import.meta.url));
/** The lowest Next.js version this project may run. */
const FLOOR = "16.4.3";

type Manifest = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};
type Lock = { packages?: Record<string, { version?: string }> };

/** True when version a is numerically below b, part by part (16.4.10 > 16.4.3). */
function before(a: string, b: string): boolean {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) < (pb[i] ?? 0);
  }
  return false;
}

/** Every way the pin can drift; empty means package.json, lock and lint agree. */
function problems(pkg: Manifest, lock: Lock): string[] {
  const next = pkg.dependencies?.next ?? "";
  const lint = pkg.devDependencies?.["eslint-config-next"] ?? "";
  const locked = lock.packages?.["node_modules/next"]?.version ?? "";
  const found: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(next)) found.push(`next is not exact: "${next}"`);
  else if (before(next, FLOOR)) found.push(`next ${next} is below ${FLOOR}`);
  if (locked !== next) found.push(`lock has "${locked}", package.json pins "${next}"`);
  if (lint !== next) found.push(`eslint-config-next is "${lint}", next is "${next}"`);
  return found;
}

/** A package.json and lockfile that agree on the given versions. */
function tree(next: string, lint = next, locked = next): [Manifest, Lock] {
  return [
    { dependencies: { next }, devDependencies: { "eslint-config-next": lint } },
    { packages: { "node_modules/next": { version: locked } } },
  ];
}

const manifest = JSON.parse(readFileSync(`${ROOT}/package.json`, "utf8")) as Manifest;
const lock = JSON.parse(readFileSync(`${ROOT}/package-lock.json`, "utf8")) as Lock;

describe("next version pin", () => {
  it("holds on this tree: exact, at least the floor, and in step", () => {
    expect(problems(manifest, lock)).toEqual([]);
  });

  const refusals: [string, string, string, string, string[]][] = [
    ["a pin below the floor", "16.4.2", "16.4.2", "16.4.2", ["next 16.4.2 is below 16.4.3"]],
    ["a range", "^16.4.3", "^16.4.3", "^16.4.3", ['next is not exact: "^16.4.3"']],
    ["a lock that disagrees", "16.4.3", "16.4.3", "16.4.2", ['lock has "16.4.2", package.json pins "16.4.3"']],
    ["a lint config that disagrees", "16.4.3", "16.4.2", "16.4.3", ['eslint-config-next is "16.4.2", next is "16.4.3"']],
  ];

  it.each(refusals)("refuses %s", (_name, next, lint, locked, expected) => {
    expect(problems(...tree(next, lint, locked))).toEqual(expected);
  });

  it("accepts a newer patch, comparing the parts numerically", () => {
    expect(problems(...tree("16.4.10"))).toEqual([]);
  });
});
