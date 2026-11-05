import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { defaultRules, hashWord, loadBlocked } from "./hygiene";

/**
 * The blocked list itself: what blocked.sha256 holds, how a word is hashed, and
 * the rule set a default scan runs. The tree scan is in tree.test.ts. These
 * tests read files on disk and hold no state, so each run checks them afresh.
 */

const HERE = dirname(fileURLToPath(import.meta.url));

/** The blocked name, in pieces, so this file holds no whole word the scan blocks. */
const NAME = ["sl", "oan"].join("");

describe("blocked.sha256", () => {
  it("TestBlockedFileHoldsOnlyHashes: digests, comments and blank lines, and nothing else", () => {
    const text = readFileSync(join(HERE, "blocked.sha256"), "utf8");
    const digests = text
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#"));

    expect(digests).toHaveLength(4);
    for (const digest of digests) {
      expect(digest).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("TestLoadBlockedRefusesPlaintext: a plaintext word throws, and the message does not echo it", () => {
    let message = "";
    try {
      loadBlocked(`${NAME}\n`);
    } catch (err) {
      message = String(err);
    }

    expect(message).toContain("line 1");
    expect(message).not.toContain(NAME);
  });
});

describe("hashWord", () => {
  it("TestHashWordIsCaseInsensitive: a word hashes the same in any case", () => {
    expect(hashWord(NAME.toUpperCase())).toBe(hashWord(NAME));
  });

  it("TestHashWordMatchesBlockedList: a blocked word's hash is in blocked.sha256", () => {
    const blocked = loadBlocked(
      readFileSync(join(HERE, "blocked.sha256"), "utf8"),
    );

    expect(blocked.has(hashWord(NAME))).toBe(true);
  });
});

describe("defaultRules", () => {
  it("TestDefaultRulesCoverEveryRule: a default scan runs all four rules", () => {
    expect([...defaultRules()].sort()).toEqual([
      "binary-file",
      "blocked-word",
      "email",
      "home-path",
    ]);
  });
});
