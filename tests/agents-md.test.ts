import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { hasCurrentAgentRules } from "next/dist/server/lib/generate-agent-files";
import { describe, expect, it } from "vitest";

/**
 * `next dev` writes a managed block into AGENTS.md in the repository root, and
 * restores it whenever the block is missing or out of date. Left untracked
 * that is a dirty tree behind every development-server run.
 *
 * AGENTS.md is committed rather than ignored, so the block is present from a
 * fresh clone and the guidance it carries -- that this is Next 16, whose
 * conventions differ from what a model was trained on -- reaches everyone
 * working here, including agents that only ever run the build and the gate.
 *
 * These two tests hold that decision in place. The first says the file is in
 * the repository rather than hidden by an ignore rule; the second asks the
 * installed `next` whether the committed block is the one it would write,
 * which is the question `next dev` asks itself before writing anything.
 */

/** The repository root, where `next dev` writes AGENTS.md. */
const ROOT = fileURLToPath(new URL("..", import.meta.url));

describe("AGENTS.md", () => {
  it("is tracked, so a fresh clone carries it before any dev-server run", () => {
    const result = spawnSync(
      "git",
      ["ls-files", "--error-unmatch", "AGENTS.md"],
      { cwd: ROOT, encoding: "utf8" }
    );

    expect(result.status, result.stderr).toBe(0);
  });

  it("holds the block the installed next writes, so a dev run leaves it alone", () => {
    // `next dev` rewrites AGENTS.md only when this is false, so a run that
    // finds the committed block current leaves the worktree clean.
    expect(hasCurrentAgentRules(ROOT)).toBe(true);
  });
});
