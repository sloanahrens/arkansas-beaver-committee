import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

interface RubricEntry {
  name: string;
  weight: number;
  guidance: string;
}

interface OmConfig {
  threshold: number;
  rubric: RubricEntry[];
}

const RAW = readFileSync(
  fileURLToPath(new URL("../.om.json", import.meta.url)),
  "utf8",
);
const config = JSON.parse(RAW) as OmConfig;

const ENTRY_NAMES = [
  "content-integrity",
  "deploy-contract",
  "tests",
  "test-engineering",
  "accessibility",
  "dependency-hygiene",
  "no-credentials",
  "fail-open-branch",
  "alarming-branch",
];

/** The guidance text of the rubric entry with this name, or undefined. */
function guidanceOf(name: string): string | undefined {
  return config.rubric.find((r) => r.name === name)?.guidance;
}

describe(".om.json", () => {
  it("keeps the nine rubric entries by name, in order", () => {
    expect(config.rubric.map((r) => r.name)).toEqual(ENTRY_NAMES);
  });

  it("describes the static export in the deploy-contract guidance", () => {
    const guidance = guidanceOf("deploy-contract") ?? "";

    expect(guidance).toContain('output: "export"');
    expect(guidance).toContain("out/");
    expect(guidance).toContain("/version.json");
  });

  // The container wording the deploy contract used to carry. Each word asks
  // a reviewer to check for a container or a server the static site does
  // not run, so none may appear in any entry.
  it.each(["Dockerfile", "$PORT", "standalone"])(
    "no rubric entry still asks for the container word %s",
    (word) => {
      const holders = config.rubric
        .filter((r) => r.guidance.includes(word))
        .map((r) => r.name);

      expect(holders).toEqual([]);
    },
  );
});
