import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * What the post-land workflow must say. `ci/post-land.workflow.yml` is a copy
 * the operator commits as `.forgejo/workflows/post-land.yml` (the
 * workflow-protect hook blocks agents from pushing files into that directory).
 *
 * The workflow name and the job key are the status context this workflow
 * yields: `post-land / check (push)`. The rig setting
 * merge_queue.post_land_status_context names that context, and this test
 * cannot read it: the setting lives outside the repository, in the rig.
 *
 * package.json declares no YAML parser, so the content is read line by line at
 * its indentation, which is enough for the small block mapping it holds.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const COPY_PATH = join(ROOT, "ci", "post-land.workflow.yml");
const LIVE_PATH = join(ROOT, ".forgejo", "workflows", "post-land.yml");

/** A significant line of the file: its own indentation and trimmed text. */
interface Line {
  indent: number;
  text: string;
}

/** The copy's content without blank lines and whole-line comments. */
function significant(content: string): Line[] {
  return content.split("\n").flatMap((raw) => {
    const text = raw.trim();
    if (text === "" || text.startsWith("#")) return [];
    return [{ indent: raw.length - raw.trimStart().length, text }];
  });
}

/** `content` with `inserted` on a new line after the first line equal to `anchor`. */
function insertAfter(content: string, anchor: string, inserted: string): string {
  const lines = content.split("\n");
  const index = lines.findIndex((line) => line.trim() === anchor);
  if (index === -1) throw new Error(`no line equal to ${JSON.stringify(anchor)}`);
  lines.splice(index + 1, 0, inserted);
  return lines.join("\n");
}

/**
 * Refuses a workflow text that sets `continue-on-error`, at job or step level.
 *
 * A job that may fail while the check posts green would defeat the post-land
 * verdict: the town reads this workflow's status as the gate's. Whether Forgejo
 * posts a success for a failed job carrying the job-level key is not verified,
 * so the key is refused at either level, as agentlab/om do (al-00j, om-31lc).
 */
function checkContinueOnError(content: string): void {
  const offending = significant(content).filter((line) =>
    /^(?:-\s+)?continue-on-error\s*:/.test(line.text)
  );
  if (offending.length > 0) {
    throw new Error(
      `continue-on-error is set: ${offending.map((line) => line.text).join(", ")}`
    );
  }
}

/** The value of a top-level `key: value` line. */
function topLevelScalar(lines: Line[], key: string): string {
  const line = lines.find(
    (entry) => entry.indent === 0 && entry.text.startsWith(`${key}:`)
  );
  if (!line) throw new Error(`no top-level key named ${key}`);
  return line.text.slice(key.length + 1).trim();
}

/** The lines under the top-level `key:` block, up to the next top-level key. */
function topLevelBlock(lines: Line[], key: string): Line[] {
  const index = lines.findIndex(
    (entry) => entry.indent === 0 && entry.text === `${key}:`
  );
  if (index === -1) throw new Error(`no top-level block named ${key}`);
  const rest = lines.slice(index + 1);
  const end = rest.findIndex((entry) => entry.indent === 0);
  return end === -1 ? rest : rest.slice(0, end);
}

/** The lines nested under `key:` inside a block, at any greater indentation. */
function childBlock(block: Line[], key: string): Line[] {
  const index = block.findIndex(
    (entry) => entry.text === `${key}:` || entry.text.startsWith(`${key}: `)
  );
  if (index === -1) throw new Error(`no block named ${key}`);
  const indent = block[index].indent;
  const rest = block.slice(index + 1);
  const end = rest.findIndex((entry) => entry.indent <= indent);
  return end === -1 ? rest : rest.slice(0, end);
}

/** The entries at the shallowest indentation of a block: its direct children. */
function directChildren(block: Line[]): Line[] {
  if (block.length === 0) return [];
  const indent = Math.min(...block.map((line) => line.indent));
  return block.filter((line) => line.indent === indent);
}

/** A `key: value` line as a pair; anything else is a parse error. */
function entry(line: Line): [string, string] {
  const match = /^([A-Za-z0-9_-]+):(?:\s(.*))?$/.exec(line.text);
  if (!match) throw new Error(`not a mapping line: ${JSON.stringify(line.text)}`);
  return [match[1], (match[2] ?? "").trim()];
}

/** A block's mapping entries; a duplicate key is refused, since it hides one. */
function entries(lines: Line[]): Map<string, string> {
  const result = new Map<string, string>();
  for (const line of lines) {
    const [key, value] = entry(line);
    if (result.has(key)) throw new Error(`duplicate key ${key}`);
    result.set(key, value);
  }
  return result;
}

/** The steps of a `steps:` block, each as its mapping entries. */
function steps(lines: Line[]): Map<string, string>[] {
  const items: Line[][] = [];
  for (const line of lines) {
    if (line.text.startsWith("- ")) {
      items.push([{ indent: line.indent + 2, text: line.text.slice(2) }]);
    } else if (items.length > 0) {
      items[items.length - 1].push(line);
    } else {
      throw new Error(`step field before the first step: ${JSON.stringify(line.text)}`);
    }
  }
  return items.map(entries);
}

/** A YAML flow sequence's items, e.g. `[main]` gives `["main"]`. */
function asList(value: string): string[] {
  const match = /^\[(.*)\]$/.exec(value);
  if (!match) throw new Error(`not a flow sequence: ${JSON.stringify(value)}`);
  return match[1]
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "");
}

/** The comment block the file starts with. */
function leadingHeader(content: string): string {
  const lines = content.split("\n");
  const first = lines.findIndex((line) => line.trim() !== "");
  if (first === -1 || !lines[first].trimStart().startsWith("#")) {
    throw new Error("the file does not start with a header comment");
  }
  const header: string[] = [];
  for (const line of lines.slice(first)) {
    if (!line.trimStart().startsWith("#")) break;
    header.push(line);
  }
  return header.join("\n");
}

/** The command that would leak a credential into a run of this workflow. */
const FORBIDDEN = [
  /secrets/i,
  /credentials/i,
  /password/i,
  /private[-_ ]key/i,
  /GT_BASE_KEY_FILE/,
];

describe("the post-land workflow copy", () => {
  const lines = significant(readFileSync(COPY_PATH, "utf8"));

  it("is named post-land", () => {
    expect(topLevelScalar(lines, "name")).toBe("post-land");
  });

  it("triggers on a push to main only", () => {
    const on = topLevelBlock(lines, "on");

    // One trigger, and it is `push`: a second key here (a dispatch, a schedule)
    // would let the check run for something main never moved for.
    const triggers = directChildren(on);
    expect(triggers.map((line) => entry(line)[0])).toEqual(["push"]);

    const push = entries(directChildren(childBlock(on, "push")));
    expect([...push.keys()]).toEqual(["branches"]);
    expect(asList(push.get("branches") ?? "")).toEqual(["main"]);
  });

  it("has exactly one job, keyed check", () => {
    // The job key is half the status context `post-land / check (push)`, so a
    // rename to anything else orphans the rig setting that names it.
    const jobs = directChildren(topLevelBlock(lines, "jobs"));

    expect(jobs.map((line) => entry(line)[0])).toEqual(["check"]);
  });

  it("runs the check on ci-aux", () => {
    const job = childBlock(topLevelBlock(lines, "jobs"), "check");

    expect(entries(directChildren(job)).get("runs-on")).toBe("ci-aux");
  });

  it("checks out with the default checkout, then runs make gate", () => {
    const job = childBlock(topLevelBlock(lines, "jobs"), "check");
    const runSteps = steps(childBlock(job, "steps"));

    // The build never calls git describe (it reads GIT_SHA from the
    // environment), so the checkout is the default one: no `with:` block.
    const checkouts = runSteps.filter(
      (step) => step.size === 1 && step.get("uses") === "actions/checkout@11d5960a326750d5838078e36cf38b85af677262"
    );
    expect(checkouts).toHaveLength(1);

    const gates = runSteps.filter(
      (step) => step.size === 1 && step.get("run") === "make gate"
    );
    expect(gates).toHaveLength(1);
  });

  it("declares no concurrency block", () => {
    // A cancelled or replaced run would leave a false red or no status at all,
    // and the rig reads this check's status.
    const concurrency = lines.filter((line) => /^concurrency\s*:/.test(line.text));

    expect(concurrency).toEqual([]);
  });

  it("sets continue-on-error on neither the job nor a step", () => {
    // The guard throws on any level, so a key added to the copy turns this red.
    checkContinueOnError(readFileSync(COPY_PATH, "utf8"));
  });

  it("holds no secrets or credentials", () => {
    // Significant lines only, so the header's own assurance ("no secrets")
    // cannot satisfy the check.
    const leaks = lines.filter((line) =>
      FORBIDDEN.some((pattern) => pattern.test(line.text))
    );

    expect(leaks).toEqual([]);
  });

  it("explains the human step and the status context in its header", () => {
    const header = leadingHeader(readFileSync(COPY_PATH, "utf8"));

    expect(header).toContain("human step");
    expect(header).toContain("post-land / check (push)");
    expect(header).toContain("merge_queue.post_land_status_context");
  });
});

describe("the pin test refuses continue-on-error", () => {
  // Each row adds the key to the reviewed text and expects the same guard the
  // pin above runs to reject it. The anchor is a line the copy holds today, so
  // a workflow whose shape drifted fails the row rather than skipping it.
  const reviewed = readFileSync(COPY_PATH, "utf8");

  it.each([
    {
      level: "job",
      anchor: "runs-on: ci-aux",
      inserted: "    continue-on-error: true",
    },
    {
      level: "step",
      anchor: "- run: make gate",
      inserted: "        continue-on-error: true",
    },
  ])("rejects the key at $level level", ({ anchor, inserted }) => {
    const mutated = insertAfter(reviewed, anchor, inserted);

    expect(() => checkContinueOnError(mutated)).toThrow(
      /continue-on-error is set/
    );
  });
});

describe("the live workflow", () => {
  it("is byte-identical to the copy when the operator has committed it", () => {
    const copy = readFileSync(COPY_PATH);

    if (!existsSync(LIVE_PATH)) {
      // Committing .forgejo/workflows/post-land.yml is the operator's step and
      // not this bead's. While it is absent, the copy is what the tests above
      // pin; once it is present, the two must not drift.
      expect(copy.byteLength).toBeGreaterThan(0);
      return;
    }

    expect(readFileSync(LIVE_PATH).equals(copy)).toBe(true);
  });
});
