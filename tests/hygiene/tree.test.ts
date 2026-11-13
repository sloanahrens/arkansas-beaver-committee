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
  type Rule,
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
      mkdirSync(join(main, "nested"));
      git(main, ["init", "-q", "-b", "main"]);
      writeFileSync(join(main, "package.json"), "{}\n");
      writeFileSync(join(main, "nested", "notes.md"), `see ${NAME} here\n`);
      writeFileSync(join(main, "clean.md"), "nothing to report\n");
      git(main, ["add", "-A"]);
      git(main, ["-c", "commit.gpgsign=false", "commit", "-q", "-m", "fixture"]);
      git(main, ["worktree", "add", "-q", "--detach", linked]);

      // A linked worktree's .git is a file; the scan must not need a directory.
      expect(statSync(join(linked, ".git")).isFile()).toBe(true);
      // findRepoRoot runs inside the linked worktree and finds that worktree's
      // own root, which it locates by package.json rather than by .git.
      const root = findRepoRoot(join(linked, "nested"));
      expect(root).toBe(linked);
      const fromMain = scanTree(main, defaultRules(), BLOCKED, []);
      const fromLinked = scanTree(root, defaultRules(), BLOCKED, []);

      expect(fromMain.map(formatFinding)).toEqual(["nested/notes.md:1: blocked-word"]);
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

  it("TestTwoBlockedWordsOnOneLineAreOneFinding: two names on one line are one finding for that line", () => {
    expect(scanText(`${NAME.toUpperCase()} ${NAME}`).map((f) => f.line)).toEqual([1]);
  });

  // A file URL to a home directory is a finding; an ordinary URL's path
  // segment is not. The fixtures are built from pieces so this file's own
  // source holds no home path.
  const FILE_URL_ROWS: Array<{ label: string; text: string; rules: string[] }> = [
    { label: "a file URL to a macOS user directory is a finding", text: planted("file:///Us", "ers/jdoe/notes.md"), rules: ["home-path"] },
    { label: "a file URL to a Linux user directory is a finding", text: planted("file:///ho", "me/jdoe/notes.md"), rules: ["home-path"] },
    { label: "an ordinary URL path segment is not a home path", text: planted("https://example.com/Us", "ers/jdoe/x"), rules: [] },
  ];

  it.each(FILE_URL_ROWS)("TestHomePathRuleMatchesFileUrls: $label", ({ text, rules }) => {
    expect(scanText(text).map((f) => f.rule)).toEqual(rules);
  });

  const EXCUSE_HOME_LINE = `cd ${HOME}`;
  // Line 1 is the excused line; line 2 is clean, so a row can cite a real line
  // where the rule does not fire.
  const EXCUSE_FILE = `${EXCUSE_HOME_LINE}\nplain\n`;
  const HOME_EXCUSE: AllowEntry = {
    path: "f.txt",
    rule: "home-path",
    lineSha256: hashLine(EXCUSE_HOME_LINE),
    reason: "fixture",
    evidence: "f.txt:1",
  };
  const allowRows: Array<{ label: string; entry: AllowEntry; bad: boolean }> = [
    {
      label: "an excuse with a reason, a line hash and evidence is sound",
      entry: HOME_EXCUSE,
      bad: false,
    },
    {
      label: "an empty reason is refused",
      entry: { ...HOME_EXCUSE, reason: "" },
      bad: true,
    },
    {
      label: "an empty path is refused",
      entry: { ...HOME_EXCUSE, path: "" },
      bad: true,
    },
    {
      label: "a file-scoped excuse for a blocked word is refused",
      entry: { path: "f.txt", rule: "blocked-word", lineSha256: "", reason: "fixture" },
      bad: true,
    },
    {
      label: "a file-scoped excuse for a home path is refused",
      entry: { ...HOME_EXCUSE, lineSha256: "" },
      bad: true,
    },
    {
      label: "a stale line hash is refused",
      entry: { ...HOME_EXCUSE, lineSha256: hashLine("no longer there") },
      bad: true,
    },
    {
      label: "evidence numbered at a line where the rule does not fire is refused",
      entry: { ...HOME_EXCUSE, evidence: "f.txt:2" },
      bad: true,
    },
    {
      label: "evidence naming another file is refused",
      entry: { ...HOME_EXCUSE, evidence: "other.txt:1" },
      bad: true,
    },
    {
      label: "evidence that is not a path and a line is refused",
      entry: { ...HOME_EXCUSE, evidence: "see the workflow" },
      bad: true,
    },
  ];

  it.each(allowRows)("TestAllowlistIsValid: $label", ({ entry, bad }) => {
    // other.txt holds the same excused line, so evidence that names it would
    // be accepted by the line-hash check alone; only the file check refuses it.
    const problems = validateAllow(
      [entry],
      memorySource({ "f.txt": EXCUSE_FILE, "other.txt": EXCUSE_FILE }),
      ["f.txt", "other.txt"],
      BLOCKED,
    );

    expect(problems.length > 0, problems.join("; ")).toBe(bad);
  });

  it("TestLineExcuseClearsOnlyItsLine: a line-hash excuse clears its finding and nothing else on the file", () => {
    const text = `${EXCUSE_HOME_LINE}\ncd ${HOME}2\n`;
    const entry: AllowEntry = {
      path: "f.txt",
      rule: "home-path",
      lineSha256: hashLine(EXCUSE_HOME_LINE),
      reason: "fixture",
      evidence: "f.txt:1",
    };

    expect(scanText(text, [entry]).map((f) => f.line)).toEqual([2]);
  });

  it("TestAllowRowsCarryEvidence: a home-path row without evidence is refused, and every shipped home-path row names its file and line", () => {
    const withoutEvidence: AllowEntry = {
      path: "f.txt",
      rule: "home-path",
      lineSha256: hashLine(EXCUSE_HOME_LINE),
      reason: "fixture",
    };
    expect(
      validateAllow(
        [withoutEvidence],
        memorySource({ "f.txt": EXCUSE_FILE }),
        ["f.txt"],
        BLOCKED,
      ),
    ).not.toEqual([]);

    // The shipped rows are checked against their own text here; the tree guard
    // confirms each evidence line is one where the rule fires in this checkout.
    const homeRows = loadAllow(ALLOW_TEXT).filter((e) => e.rule === "home-path");
    expect(homeRows.length).toBeGreaterThan(0);
    for (const row of homeRows) {
      const evidence = row.evidence ?? "";
      const colon = evidence.lastIndexOf(":");
      expect(colon, `${row.path}: a home-path row needs evidence as path:line`).toBeGreaterThan(0);
      expect(evidence.slice(0, colon)).toBe(row.path);
      expect(evidence.slice(colon + 1)).toMatch(/^[1-9]\d*$/);
    }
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

  it("TestHandleWordHashIsTheHandlesHash: the handle excuse is the handle's hash", () => {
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

  it("TestBinaryPathExcuseClearsTheBinary: a path-only excuse with a reason clears the binary", () => {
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

  it("TestBinaryExcuseNamingALineHashIsRefused: a binary excuse that names a line hash is refused", () => {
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

  // A tracked path whose name holds a blocked word is one blocked-word finding
  // for the path, at line 0, whatever the content. The fixtures' content is
  // clean, so only the path can be the reason for a finding.
  const CLEAN = "nothing to report\n";
  const PATH_ROWS: Array<{ label: string; path: string; rules: string[] }> = [
    { label: "a blocked word in a file name is one finding", path: `docs/${NAME}-notes.md`, rules: ["blocked-word"] },
    { label: "a blocked word in a directory name is one finding", path: `crew/${NAME}/readme.md`, rules: ["blocked-word"] },
    { label: "two blocked words in one path are one finding", path: `${NAME}/${NAME.toUpperCase()}.md`, rules: ["blocked-word"] },
    { label: "a path with no blocked word is no finding", path: "docs/plain.md", rules: [] },
  ];

  it.each(PATH_ROWS)("TestBlockedWordInPathIsOneFinding: $label", ({ path, rules }) => {
    const found = scan(memorySource({ [path]: CLEAN }), [path], defaultRules(), BLOCKED, []);

    expect(found.map((f) => f.rule)).toEqual(rules);
    expect(found.every((f) => f.line === 0)).toBe(true);
  });

  it("TestBlockedPathIsPrintedMasked: the report masks the word in the path and never repeats it", () => {
    const path = `docs/${NAME}-notes.md`;
    const found = scan(memorySource({ [path]: CLEAN }), [path], defaultRules(), BLOCKED, []);

    expect(found.map(formatFinding)).toEqual(["docs/***-notes.md:0: blocked-word"]);
    expect(JSON.stringify(found)).not.toContain(NAME);
  });

  it("TestContentFindingUnderBlockedPathIsMasked: a content finding in a blocked-named file prints the path masked", () => {
    const path = `docs/${NAME}-notes.md`;
    const found = scan(memorySource({ [path]: `see ${NAME}\n` }), [path], defaultRules(), BLOCKED, []);

    expect(found.map(formatFinding)).toEqual([
      "docs/***-notes.md:0: blocked-word",
      "docs/***-notes.md:1: blocked-word",
    ]);
  });

  const PATH_EXCUSE_ROWS: Array<{ label: string; entry: AllowEntry }> = [
    {
      label: "a row naming the file's line hash does not excuse the path",
      entry: { path: `docs/${NAME}-notes.md`, rule: "blocked-word", lineSha256: hashLine(CLEAN.trimEnd()), reason: "fixture" },
    },
    {
      label: "a row with an empty hash does not excuse the path",
      entry: { path: `docs/${NAME}-notes.md`, rule: "blocked-word", lineSha256: "", reason: "fixture" },
    },
  ];

  it.each(PATH_EXCUSE_ROWS)("TestAllowRowDoesNotExcusePathFinding: $label", ({ entry }) => {
    const path = entry.path;
    const found = scan(memorySource({ [path]: CLEAN }), [path], defaultRules(), BLOCKED, [entry]);

    expect(found.map((f) => f.rule)).toEqual(["blocked-word"]);
    expect(found.map((f) => f.line)).toEqual([0]);
  });

  it("TestPathFindingRowIsRefused: validateAllow refuses an allow row for a path finding", () => {
    const path = `docs/${NAME}-notes.md`;
    const entry: AllowEntry = {
      path,
      rule: "blocked-word",
      lineSha256: hashLine(CLEAN.trimEnd()),
      reason: "fixture",
    };

    expect(
      validateAllow([entry], memorySource({ [path]: CLEAN }), [path], BLOCKED),
    ).not.toEqual([]);
  });

  it("TestBlockedNameBinaryKeepsItsPathFinding: a blocked-name binary is a path finding and a binary finding, and a binary excuse clears only the binary", () => {
    const path = `docs/${NAME}-notes.md`;
    const fsys = memorySource({ [path]: BINARY });
    const binaryExcuse: AllowEntry = {
      path,
      rule: "binary-file",
      lineSha256: "",
      reason: "image asset",
    };

    expect(scan(fsys, [path], defaultRules(), BLOCKED, []).map(formatFinding)).toEqual([
      "docs/***-notes.md:0: blocked-word",
      "docs/***-notes.md:0: binary-file",
    ]);
    expect(
      scan(fsys, [path], defaultRules(), BLOCKED, [binaryExcuse]).map(formatFinding),
    ).toEqual(["docs/***-notes.md:0: blocked-word"]);
    expect(validateAllow([binaryExcuse], fsys, [path], BLOCKED)).toEqual([]);
  });

  const RULE_SWITCH_ROWS: Array<{ label: string; rules: Rule[]; reported: boolean }> = [
    { label: "with blocked-word switched off, a blocked-word path is no finding", rules: ["home-path"], reported: false },
    { label: "with blocked-word switched on, a blocked-word path is one finding", rules: ["blocked-word"], reported: true },
  ];

  it.each(RULE_SWITCH_ROWS)("TestBlockedWordPathFollowsItsRuleSwitch: $label", ({ rules, reported }) => {
    const path = `docs/${NAME}-notes.md`;
    const found = scan(memorySource({ [path]: CLEAN }), [path], rules, BLOCKED, []);

    expect(found.map(formatFinding)).toEqual(
      reported ? ["docs/***-notes.md:0: blocked-word"] : [],
    );
  });
});

/** A git repository at dir, with the given files committed on main. */
function makeRepo(dir: string, files: Record<string, string>): void {
  mkdirSync(dir, { recursive: true });
  git(dir, ["init", "-q", "-b", "main"]);
  for (const [path, text] of Object.entries(files)) {
    writeFileSync(join(dir, path), text);
  }
  git(dir, ["add", "-A"]);
  git(dir, ["-c", "commit.gpgsign=false", "commit", "-q", "-m", "fixture"]);
}

describe("excuse scope, the ssh remote, the git reads and the rule set", () => {
  const HOME_LINE = `cd ${HOME}`;

  it("TestExcuseIsScopedToItsPath: an excuse clears its own file's line and not the same line in another file", () => {
    const entry: AllowEntry = {
      path: "f.txt",
      rule: "home-path",
      lineSha256: hashLine(HOME_LINE),
      reason: "fixture",
      evidence: "f.txt:1",
    };
    const fsys = memorySource({ "f.txt": `${HOME_LINE}\n`, "g.txt": `${HOME_LINE}\n` });

    const found = scan(fsys, ["f.txt", "g.txt"], defaultRules(), BLOCKED, [entry]);

    expect(found.map(formatFinding)).toEqual(["g.txt:1: home-path"]);
  });

  it("TestExcuseIsScopedToItsRule: a row of another rule with the same line hash excuses nothing", () => {
    const entry: AllowEntry = {
      path: "f.txt",
      rule: "email",
      lineSha256: hashLine(HOME_LINE),
      reason: "fixture",
    };
    const fsys = memorySource({ "f.txt": `${HOME_LINE}\n` });

    const found = scan(fsys, ["f.txt"], defaultRules(), BLOCKED, [entry]);

    expect(found.map(formatFinding)).toEqual(["f.txt:1: home-path"]);
  });

  it("TestAllowRowLineMustBeInItsOwnFile: validateAllow refuses a row whose line is in another file only", () => {
    const line = `write ${MAIL}`;
    const entry: AllowEntry = {
      path: "f.txt",
      rule: "email",
      lineSha256: hashLine(line),
      reason: "fixture",
    };
    const fsys = memorySource({ "f.txt": "plain\n", "other.txt": `${line}\n` });

    const problems = validateAllow([entry], fsys, ["f.txt", "other.txt"], BLOCKED);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/matches no tracked line/);
  });

  it("TestAllowRowForItsOwnFileIsSound: the same row is sound when its line is in its own file", () => {
    const line = `write ${MAIL}`;
    const entry: AllowEntry = {
      path: "f.txt",
      rule: "email",
      lineSha256: hashLine(line),
      reason: "fixture",
    };
    const fsys = memorySource({ "f.txt": `${line}\n` });

    expect(validateAllow([entry], fsys, ["f.txt"], BLOCKED)).toEqual([]);
  });

  // An address is an ssh remote only when it is exactly git and a path
  // character follows its colon. A space or a slash after the host, a bare
  // host at the end of the line, and a colon that ends the line each leave it
  // a mailbox-shaped finding.
  const SSH_ROWS: Array<{ label: string; text: string; rules: string[] }> = [
    { label: "git@host followed by a space is a finding", text: planted("clone git", "@github.com now"), rules: ["email"] },
    { label: "git@host followed by a slash is a finding", text: planted("clone git", "@github.com/org/repo"), rules: ["email"] },
    { label: "git@host at the end of a line is a finding", text: planted("clone git", "@github.com"), rules: ["email"] },
    { label: "git@host: at the end of a line is a finding", text: planted("clone git", "@github.com:"), rules: ["email"] },
    { label: "git@host: with a path after the colon is no finding", text: planted("clone git", "@github.com:org/repo.git"), rules: [] },
  ];

  it.each(SSH_ROWS)("TestSshRemoteNeedsAPathAfterTheColon: $label", ({ text, rules }) => {
    expect(scanText(text).map((f) => f.rule)).toEqual(rules);
  });

  // The handle is excused only on a repository URL: a github.com/ path, or an
  // scp-style clone address. A bare host name beside the handle does not excuse it.
  const BARE_HOST_ROWS: Array<{ label: string; text: string; rules: string[] }> = [
    { label: "a handle after a bare github.com host is a finding", text: `github.com ${HANDLE}`, rules: ["blocked-word"] },
    { label: "a handle before a bare github.com host is a finding", text: `${HANDLE} at github.com`, rules: ["blocked-word"] },
  ];

  it.each(BARE_HOST_ROWS)("TestHandleNeedsAGitHubPath: $label", ({ text, rules }) => {
    expect(scanText(text).map((f) => f.rule)).toEqual(rules);
  });

  it("TestTreeScanReadsUntrackedFiles: an untracked file git does not ignore is scanned, and an ignored one is not", () => {
    const base = mkdtempSync(join(tmpdir(), "hygiene-"));
    try {
      makeRepo(base, { "package.json": "{}\n", ".gitignore": "ignored/\n" });
      writeFileSync(join(base, "draft.md"), `see ${NAME}\n`);
      mkdirSync(join(base, "ignored"));
      writeFileSync(join(base, "ignored", "cache.md"), `see ${NAME}\n`);

      expect(scanTree(base, defaultRules(), BLOCKED, []).map(formatFinding)).toEqual([
        "draft.md:1: blocked-word",
      ]);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });

  it("TestTrackedFilesIgnoresCallerGitDir: a GIT_DIR in the process environment does not change the files listed", () => {
    const base = mkdtempSync(join(tmpdir(), "hygiene-"));
    const priorGitDir = process.env.GIT_DIR;
    try {
      const mine = join(base, "mine");
      const other = join(base, "other");
      makeRepo(mine, { "package.json": "{}\n", "mine.md": "clean\n" });
      makeRepo(other, { "other.md": "clean\n" });

      process.env.GIT_DIR = join(other, ".git");

      expect(trackedFiles(mine).sort()).toEqual(["mine.md", "package.json"]);
    } finally {
      if (priorGitDir === undefined) delete process.env.GIT_DIR;
      else process.env.GIT_DIR = priorGitDir;
      rmSync(base, { recursive: true, force: true });
    }
  });

  it("TestRuleSetFiltersHomePath: a scan that names only the email rule reports nothing for a home-path line", () => {
    const fsys = memorySource({ "f.txt": `${HOME_LINE}\n` });

    expect(scan(fsys, ["f.txt"], ["email"], BLOCKED, [])).toEqual([]);
  });

  it("TestRuleSetKeepsTheNamedRule: the same scan with the home-path rule named reports the line", () => {
    const fsys = memorySource({ "f.txt": `${HOME_LINE}\n` });

    expect(scan(fsys, ["f.txt"], ["home-path"], BLOCKED, []).map(formatFinding)).toEqual([
      "f.txt:1: home-path",
    ]);
  });
});
