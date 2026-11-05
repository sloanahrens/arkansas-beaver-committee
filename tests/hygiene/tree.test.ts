import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  type AllowEntry,
  HANDLE_WORD_HASH,
  defaultRules,
  diskSource,
  findRepoRoot,
  formatFinding,
  gitEnv,
  hashLine,
  hashWord,
  loadAllow,
  loadBlocked,
  memorySource,
  scan,
  scanTree,
  trackedFiles,
  validateAllow,
} from "./hygiene";

/**
 * The tree scan and the scanner's rules. Vitest does not cache test results,
 * so each run reads every tracked file again: a clean tree is checked, never
 * remembered from an earlier run. The tests are hermetic: no network, no
 * model. TestNoOperatorNameInTree is the only one that reads this repository
 * (its tracked files, read-only, through git); the linked-worktree test builds
 * its own repository under the OS temp directory and removes it, and every
 * other test plants its files in memory.
 *
 * The blocked name, the handle and the home and mail fixtures are assembled
 * from pieces, so this file holds no whole word the scan would report.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const BLOCKED = loadBlocked(readFileSync(join(HERE, "blocked.sha256"), "utf8"));
const ALLOW_TEXT = readFileSync(join(HERE, "allow.tsv"), "utf8");

/** The blocked name, in pieces. */
const NAME = ["sl", "oan"].join("");
/** The GitHub account name, in pieces: the handle word. */
const HANDLE = ["sl", "oan", "ah", "rens"].join("");
/** A home-directory path, in pieces, for a fixture line. */
const HOME = ["/Us", "ers/", "jdoe"].join("");
/** A personal address, in pieces, for a fixture line. */
const MAIL = ["jdoe", "@", "gmail", ".com"].join("");

/** Joins fixture pieces, so no source line of this file forms an address. */
function planted(a: string, b: string): string {
  return a + b;
}

function scanText(text: string, allow: AllowEntry[] = []) {
  return scan(
    memorySource({ "f.txt": text }),
    ["f.txt"],
    defaultRules(),
    BLOCKED,
    allow,
  );
}

function git(cwd: string, args: string[]): void {
  execFileSync("git", args, {
    cwd,
    env: gitEnv({
      GIT_AUTHOR_NAME: "hygiene test",
      GIT_AUTHOR_EMAIL: "hygiene@example.invalid",
      GIT_COMMITTER_NAME: "hygiene test",
      GIT_COMMITTER_EMAIL: "hygiene@example.invalid",
    }),
    stdio: ["ignore", "pipe", "pipe"],
  });
}

describe("the tracked tree", () => {
  it("TestNoOperatorNameInTree: every tracked file is clean and every excuse in allow.tsv is sound", () => {
    // The one test allowed to read this checkout. The allowlist check lives
    // here and not in a test of its own because no other test may list the
    // real tree: it names paths and line hashes, which only this test holds.
    const root = findRepoRoot(HERE);
    const paths = trackedFiles(root);
    const allow = loadAllow(ALLOW_TEXT);

    expect(
      scan(diskSource(root), paths, defaultRules(), BLOCKED, allow).map(
        formatFinding,
      ),
    ).toEqual([]);
    expect(validateAllow(allow, diskSource(root), paths, BLOCKED)).toEqual([]);
  });

  it("TestTreeScanWorksInLinkedWorktree: a linked worktree of a fixture repository has the main checkout's findings", () => {
    const base = mkdtempSync(join(tmpdir(), "hygiene-"));
    try {
      const main = join(base, "main");
      const linked = join(base, "linked");
      mkdirSync(main);
      git(main, ["init", "-q", "-b", "main"]);
      writeFileSync(join(main, "notes.md"), `see ${NAME} here\n`);
      writeFileSync(join(main, "clean.md"), "nothing to report\n");
      git(main, ["add", "-A"]);
      git(main, ["-c", "commit.gpgsign=false", "commit", "-q", "-m", "fixture"]);
      git(main, ["worktree", "add", "-q", "--detach", linked]);

      // A linked worktree's .git is a file; the scan must not need a directory.
      expect(statSync(join(linked, ".git")).isFile()).toBe(true);
      const fromMain = scanTree(main, defaultRules(), BLOCKED, []);
      const fromLinked = scanTree(linked, defaultRules(), BLOCKED, []);

      expect(fromMain.map(formatFinding)).toEqual(["notes.md:1: blocked-word"]);
      expect(fromLinked).toEqual(fromMain);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});

describe("the scanner", () => {
  it("TestScanReportsFindings: one finding per planted shape, naming path and line, never the text", () => {
    const files = {
      "docs/name.md": `intro\nsee ${NAME} here\n`,
      "docs/home.md": `cd ${HOME}\n`,
      "docs/mail.md": `write ${MAIL}\n`,
      "img/logo.bin": Buffer.concat([
        Buffer.from([0x89, 0x00]),
        Buffer.from(NAME),
      ]),
    };
    const findings = scan(
      memorySource(files),
      Object.keys(files),
      defaultRules(),
      BLOCKED,
      [],
    );

    expect(findings).toEqual([
      { path: "docs/name.md", line: 2, rule: "blocked-word" },
      { path: "docs/home.md", line: 1, rule: "home-path" },
      { path: "docs/mail.md", line: 1, rule: "email" },
      { path: "img/logo.bin", line: 0, rule: "binary-file" },
    ]);
    const report = JSON.stringify(findings) + findings.map(formatFinding).join("\n");
    for (const secret of [NAME, HOME, "jdoe", MAIL]) {
      expect(report).not.toContain(secret);
    }
  });

  it("TestUnreadableListedFileThrows: a listed file the source cannot read is never reported clean", () => {
    expect(() =>
      scan(memorySource({}), ["gone.md"], defaultRules(), BLOCKED, []),
    ).toThrow();
  });

  const WHOLE_WORD: Array<{ label: string; text: string; rules: string[] }> = [
    { label: "a name after words is a finding", text: `see ${NAME}`, rules: ["blocked-word"] },
    { label: "a name in capitals is a finding", text: NAME.toUpperCase(), rules: ["blocked-word"] },
    { label: "a name after a slash is a finding", text: `crew/${NAME}`, rules: ["blocked-word"] },
    { label: "a name before a hyphen and suffix is a finding", text: `${NAME}-7fc`, rules: ["blocked-word"] },
    { label: "an underscore separates words", text: `${NAME}_x`, rules: ["blocked-word"] },
    { label: "a name followed by digits is one word", text: `${NAME}2x`, rules: [] },
    { label: "a name inside a longer word is not a finding", text: `x${NAME}`, rules: [] },
  ];

  it.each(WHOLE_WORD)("TestBlockedWordsWholeWord: $label", ({ text, rules }) => {
    expect(scanText(text).map((f) => f.rule)).toEqual(rules);
  });

  it("TestBlockedWordsWholeWord: two names on one line are one finding for that line", () => {
    expect(scanText(`${NAME.toUpperCase()} ${NAME}`).map((f) => f.line)).toEqual([1]);
  });

  const EXCUSE_HOME_LINE = `cd ${HOME}`;
  const allowRows: Array<{ label: string; entry: AllowEntry; bad: boolean }> = [
    {
      label: "an excuse with a reason and a line hash is sound",
      entry: { path: "f.txt", rule: "home-path", lineSha256: hashLine(EXCUSE_HOME_LINE), reason: "fixture" },
      bad: false,
    },
    {
      label: "an empty reason is refused",
      entry: { path: "f.txt", rule: "home-path", lineSha256: hashLine(EXCUSE_HOME_LINE), reason: "" },
      bad: true,
    },
    {
      label: "an empty path is refused",
      entry: { path: "", rule: "home-path", lineSha256: hashLine(EXCUSE_HOME_LINE), reason: "fixture" },
      bad: true,
    },
    {
      label: "a file-scoped excuse for a blocked word is refused",
      entry: { path: "f.txt", rule: "blocked-word", lineSha256: "", reason: "fixture" },
      bad: true,
    },
    {
      label: "a file-scoped excuse for a home path is refused",
      entry: { path: "f.txt", rule: "home-path", lineSha256: "", reason: "fixture" },
      bad: true,
    },
    {
      label: "a stale line hash is refused",
      entry: { path: "f.txt", rule: "home-path", lineSha256: hashLine("no longer there"), reason: "fixture" },
      bad: true,
    },
  ];

  it.each(allowRows)("TestAllowlistIsValid: $label", ({ entry, bad }) => {
    const problems = validateAllow(
      [entry],
      memorySource({ "f.txt": `${EXCUSE_HOME_LINE}\n` }),
      ["f.txt"],
      BLOCKED,
    );

    expect(problems.length > 0, problems.join("; ")).toBe(bad);
  });

  it("TestAllowlistIsValid: a line-hash excuse clears its finding and nothing else on the file", () => {
    const text = `${EXCUSE_HOME_LINE}\ncd ${HOME}2\n`;
    const entry: AllowEntry = {
      path: "f.txt",
      rule: "home-path",
      lineSha256: hashLine(EXCUSE_HOME_LINE),
      reason: "fixture",
    };

    expect(scanText(text, [entry]).map((f) => f.line)).toEqual([2]);
  });

  it("TestAStaleRowForAFixedLineIsRefusedEvenWhenTheLineIsStillThere: the rule must still fire on the excused line", () => {
    // The line was an address when the excuse was written; it is now a
    // placeholder, and the row outlived the reason it had. The hash still
    // matches a line in the file, so only the rule check can refuse it.
    const fixed = planted("write user", "@example.com");
    const entry: AllowEntry = {
      path: "f.txt",
      rule: "email",
      lineSha256: hashLine(fixed),
      reason: "was a personal address",
    };
    const fsys = memorySource({ "f.txt": `${fixed}\n` });

    expect(validateAllow([entry], fsys, ["f.txt"], BLOCKED)).not.toEqual([]);
  });

  const HANDLE_ROWS: Array<{ label: string; text: string; rules: string[] }> = [
    { label: "the handle alone on a github.com/ line is excused", text: `github.com/${HANDLE}/beaver`, rules: [] },
    { label: "the handle alone on an ssh clone line is excused", text: planted("git", `@github.com:${HANDLE}/beaver.git`), rules: [] },
    { label: "a name beside the handle is still a finding", text: `github.com/${HANDLE} ${NAME}`, rules: ["blocked-word"] },
    { label: "an email beside the handle is still a finding", text: `github.com/${HANDLE} ${MAIL}`, rules: ["email"] },
    { label: "a home path beside the handle is still a finding", text: `github.com/${HANDLE} ${HOME}`, rules: ["home-path"] },
    { label: "the handle off a github line is a finding", text: `see ${HANDLE}`, rules: ["blocked-word"] },
  ];

  it.each(HANDLE_ROWS)("TestLineExcuseCoversOnlyTheHandle: $label", ({ text, rules }) => {
    expect(scanText(text).map((f) => f.rule)).toEqual(rules);
  });

  // The address shapes: each placeholder domain is no finding, every
  // lookalike is a finding, and an address followed by a colon in prose is a
  // finding unless it is an ssh remote with a path right after the colon.
  const ADDRESS_ROWS: Array<{ label: string; text: string; rules: string[] }> = [
    { label: "example.com is a placeholder", text: planted("write user", "@example.com"), rules: [] },
    { label: "example.org is a placeholder", text: planted("write user", "@example.org"), rules: [] },
    { label: "example.net is a placeholder", text: planted("write user", "@example.net"), rules: [] },
    { label: "a subdomain of example.com is a placeholder", text: planted("write user", "@mail.example.com"), rules: [] },
    { label: "a .test domain is a placeholder", text: planted("write user", "@mail.test"), rules: [] },
    { label: "a .invalid domain is a placeholder", text: planted("write user", "@mail.invalid"), rules: [] },
    { label: "a .example domain is a placeholder", text: planted("write user", "@mail.example"), rules: [] },
    { label: "a .localhost domain is a placeholder", text: planted("write user", "@agent.localhost"), rules: [] },
    { label: "a gastown.local address is a placeholder", text: planted("write agent", "@gastown.local"), rules: [] },
    { label: "a subdomain of gastown.local is a placeholder", text: planted("write agent", "@beaver.gastown.local"), rules: [] },
    { label: "an ssh remote with a relative path after the colon is no address", text: planted("clone git", "@github.com:org/repo.git"), rules: [] },
    { label: "an ssh remote with an absolute path after the colon is no address", text: planted("clone git", "@github.com:/srv/repo.git"), rules: [] },
    { label: "notexample.com is not example.com", text: planted("write user", "@notexample.com"), rules: ["email"] },
    { label: "example.com.evil.io is not example.com", text: planted("write user", "@example.com.evil.io"), rules: ["email"] },
    { label: "example.com-x.io is not example.com", text: planted("write user", "@example.com-x.io"), rules: ["email"] },
    { label: "x.invalid.io is not .invalid", text: planted("write user", "@x.invalid.io"), rules: ["email"] },
    { label: "testing.io is not .test", text: planted("write user", "@testing.io"), rules: ["email"] },
    { label: "a last label that starts with a letter is an address even with digits", text: planted("write user", "@foo.c0m"), rules: ["email"] },
    { label: "a real domain is a finding", text: `write ${MAIL}`, rules: ["email"] },
    { label: "gitx@ is not an ssh remote", text: planted("clone gitx", "@github.com:org/repo.git"), rules: ["email"] },
    { label: "xgit@ is not an ssh remote", text: planted("clone xgit", "@github.com:org/repo.git"), rules: ["email"] },
    { label: "writer@ is not an ssh remote", text: planted("clone writer", "@github.com:org/repo.git"), rules: ["email"] },
    { label: "an address followed by a colon and prose is a finding", text: planted("clone git", "@github.com: see the readme"), rules: ["email"] },
    { label: "a writer address followed by a colon in prose is a finding", text: planted("write writer", "@real-domain.io: hello"), rules: ["email"] },
    { label: "credentials in a URL are not an address", text: planted("fetch user:password", "@127.0.0.1"), rules: [] },
  ];

  it.each(ADDRESS_ROWS)(
    "TestAnAddressFollowedByAColonInProseIsAFinding: $label",
    ({ text, rules }) => {
      expect(scanText(text).map((f) => f.rule)).toEqual(rules);
    },
  );

  it("TestLineExcuseCoversOnlyTheHandle: the handle excuse is the handle's hash", () => {
    expect(HANDLE_WORD_HASH).toBe(hashWord(HANDLE));
  });

  const BINARY = Buffer.concat([Buffer.from([0x00]), Buffer.from(NAME)]);

  it("TestTrackedBinaryIsAFinding: a tracked binary is one binary-file finding, and its content is never scanned", () => {
    const findings = scan(
      memorySource({ "img/logo.png": BINARY }),
      ["img/logo.png"],
      defaultRules(),
      BLOCKED,
      [],
    );

    expect(findings).toEqual([{ path: "img/logo.png", line: 0, rule: "binary-file" }]);
  });

  it("TestTrackedBinaryIsAFinding: a path-only excuse with a reason clears the binary", () => {
    const entry: AllowEntry = {
      path: "img/logo.png",
      rule: "binary-file",
      lineSha256: "",
      reason: "image asset",
    };
    const fsys = memorySource({ "img/logo.png": BINARY });

    expect(scan(fsys, ["img/logo.png"], defaultRules(), BLOCKED, [entry])).toEqual([]);
    expect(validateAllow([entry], fsys, ["img/logo.png"], BLOCKED)).toEqual([]);
  });

  it("TestTrackedBinaryIsAFinding: a binary excuse that names a line hash is refused", () => {
    const entry: AllowEntry = {
      path: "img/logo.png",
      rule: "binary-file",
      lineSha256: hashLine("x"),
      reason: "image asset",
    };

    expect(
      validateAllow([entry], memorySource({ "img/logo.png": BINARY }), ["img/logo.png"], BLOCKED),
    ).not.toEqual([]);
  });

  it("TestAllowFileRejectsMalformedRow: a row without four columns is refused at load", () => {
    expect(() => loadAllow("docs/a.md\thome-path\tonly-three\n")).toThrow(/4 tab-separated/);
  });
});
