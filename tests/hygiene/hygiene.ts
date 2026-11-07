/**
 * The operator-name scanner. It reads the files a repository tracks and
 * reports three shapes of text: a blocked word (the operator's name, held only
 * as SHA-256 hashes of lower-case words in blocked.sha256), a home-directory
 * path, and an email address that is not a reserved example address. A tracked
 * file holding a NUL byte is a binary-file finding, and its content is never
 * scanned.
 *
 * A tracked path whose name holds a blocked word is one blocked-word finding
 * for the path, at line 0 (the whole file), whatever the content. It is never
 * excused, and the printed path masks the word.
 *
 * A finding names the path, the line and the rule. It never repeats the
 * matched text, so a report cannot leak the name it is looking for.
 *
 * Excuses are line-scoped. An allowlist entry is (path, rule, SHA-256 of the
 * exact line content, reason); a binary-file entry is path-only, because a
 * binary has no lines to hash. A blocked-word or home-path excuse can never
 * cover a whole file, and a path finding has no excuse at all. A home-path
 * excuse also carries an evidence field naming the file and line that holds
 * the path, as path:line: a reason that only describes where the path comes
 * from is the author's word, not evidence.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

export type Rule = "blocked-word" | "home-path" | "email" | "binary-file";

const ALL_RULES: readonly Rule[] = [
  "blocked-word",
  "home-path",
  "email",
  "binary-file",
];

/** Every rule the scan knows, in the order a report names them. */
export function defaultRules(): Rule[] {
  return [...ALL_RULES];
}

/**
 * One reported match. line is 1-based; 0 means the whole file (a binary, or a
 * path whose name holds a blocked word). path is masked for the report.
 */
export interface Finding {
  path: string;
  line: number;
  rule: Rule;
}

/** Renders a finding for a report. The matched text is not part of it. */
export function formatFinding(f: Finding): string {
  return `${f.path}:${f.line}: ${f.rule}`;
}

/** An allowlist entry. See the module comment for what each field means. */
export interface AllowEntry {
  path: string;
  rule: Rule;
  /** SHA-256 of the exact line the excuse covers; empty only for binary-file. */
  lineSha256: string;
  /** Why the match is not the operator's name, email or home. Never empty. */
  reason: string;
  /**
   * The file and line that holds the excused text, as path:line. Required for
   * a home-path entry and refused when it names a line where the rule does not
   * fire; unused by the other rules.
   */
  evidence?: string;
}

/**
 * Reads the files a scan names. read throws when a file cannot be read: an
 * unreadable file is never a clean one.
 */
export interface FileSource {
  read(path: string): Buffer;
}

/** The files of a checkout on disk, under root. */
export function diskSource(root: string): FileSource {
  return { read: (path) => readFileSync(join(root, path)) };
}

/** An in-memory file set, for tests that plant their own content. */
export function memorySource(
  files: Readonly<Record<string, string | Buffer>>,
): FileSource {
  return {
    read(path) {
      if (!Object.prototype.hasOwnProperty.call(files, path)) {
        throw new Error(`${path}: not in the file set`);
      }
      const data = files[path];
      return Buffer.isBuffer(data) ? data : Buffer.from(data, "utf8");
    },
  };
}

const HEX64 = /^[0-9a-f]{64}$/;

/** SHA-256 of a text, as lower-case hex. */
export function hashLine(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** The hash a blocked word is held by: SHA-256 of its lower-case form. */
export function hashWord(word: string): string {
  return hashLine(word.toLowerCase());
}

/**
 * The operator's GitHub account name, as the hash of its word. A line that
 * holds a repository URL (github.com/, or an scp-style git clone address with
 * a path right after the colon) excuses this one word and nothing else on the
 * line: a name, an email or a home path beside it is still a finding. Reason:
 * the repository URL names this account, and a URL that loses it does not link
 * to the repository (class 3: an address, not prose).
 */
export const HANDLE_WORD_HASH =
  "e935640741692c6145bec1cafb0069a99f90baa514bf2e3be6b0ce0c0836550c";

/**
 * Parses blocked.sha256: one SHA-256 hex digest per line, with blank lines and
 * `#` comments allowed. A line that is not a digest throws, and the message
 * does not echo it: a mistyped entry may be a plaintext name.
 */
export function loadBlocked(text: string): Set<string> {
  const out = new Set<string>();
  text.split("\n").forEach((raw, i) => {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) return;
    if (!HEX64.test(line)) {
      throw new Error(
        `blocked.sha256 line ${i + 1}: not a lower-case SHA-256 hex digest`,
      );
    }
    out.add(line);
  });
  return out;
}

/**
 * Parses allow.tsv: four tab-separated columns per row (path, rule, line
 * SHA-256, reason) and an optional fifth (evidence), with blank lines and `#`
 * comments allowed. Content is checked by validateAllow, not here, so a bad row
 * is reported with the rest.
 */
export function loadAllow(text: string): AllowEntry[] {
  const out: AllowEntry[] = [];
  text.split("\n").forEach((raw, i) => {
    if (raw.trim() === "" || raw.startsWith("#")) return;
    const cols = raw.split("\t");
    if (cols.length !== 4 && cols.length !== 5) {
      throw new Error(
        `allow.tsv line ${i + 1}: want 4 tab-separated columns: path, rule, line sha256, reason (and optionally a fifth, evidence)`,
      );
    }
    const [path, rule, lineSha256, reason, evidence] = cols;
    const entry: AllowEntry = { path, rule: rule as Rule, lineSha256, reason };
    if (evidence !== undefined) entry.evidence = evidence;
    out.push(entry);
  });
  return out;
}

/** A word is a maximal run of letters and digits; everything else separates. */
const WORD = /[\p{L}\p{Nd}]+/gu;

/**
 * A home directory: /Users/<name> or /home/<name>. A path segment of an
 * ordinary URL is not one (`https://host/Users/x`), but a file URL is:
 * `file:///Users/<name>` and `file:///home/<name>` are findings.
 */
const HOME_PATH =
  /(?:file:\/\/\/|(?<![\w./:-])\/)(?:Users|home)\/[\w.-]+/;

/**
 * An email-shaped string: a local part, an @, and a dotted domain whose last
 * label starts with a letter. `user:password@127.0.0.1` is not one, because
 * its last label is a digit.
 */
const EMAIL =
  /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z][A-Za-z0-9-]*)/g;

/** Placeholder domains, and the domains town agents use. */
const RESERVED_DOMAINS = [
  "example.com",
  "example.org",
  "example.net",
  "gastown.local",
];

/** A reserved last label: any domain ending in one of these is a placeholder. */
const RESERVED_LAST_LABELS = new Set(["invalid", "example", "test", "localhost"]);

/**
 * True when an email domain is a placeholder. The reserved names are matched
 * on WHOLE LABELS, so their subdomains are placeholders and lookalikes
 * (`notexample.com`, `example.com.evil.io`, `example.com-x.io`, `x.invalid.io`,
 * `testing.io`) are not. The domain is lower-case here.
 */
function isReservedDomain(domain: string): boolean {
  const labels = domain.split(".");
  if (RESERVED_LAST_LABELS.has(labels[labels.length - 1])) return true;
  return RESERVED_DOMAINS.some(
    (base) => domain === base || domain.endsWith(`.${base}`),
  );
}

/**
 * True when a match is the scp-style address of a repository, not a mailbox:
 * the user is exactly `git` AND a path character (anything but whitespace)
 * comes right after the colon. `gitx@`, `xgit@` and `writer@` forms, and
 * `git@host: prose` (a space after the colon), stay findings, and so does a
 * `git@host:` at the end of a line.
 */
function isSshRemote(text: string, match: RegExpMatchArray): boolean {
  const start = match.index ?? 0;
  const address = match[0];
  if (address.slice(0, address.indexOf("@")).toLowerCase() !== "git") {
    return false;
  }
  if (text[start + address.length] !== ":") return false;
  const after = text[start + address.length + 1];
  return after !== undefined && !/\s/.test(after);
}

function hasBlockedWord(text: string, blocked: ReadonlySet<string>): boolean {
  const onGithub = text.includes("github.com/") || text.includes("git@github.com:");
  for (const [word] of text.matchAll(WORD)) {
    const h = hashWord(word);
    if (!blocked.has(h)) continue;
    if (onGithub && h === HANDLE_WORD_HASH) continue;
    return true;
  }
  return false;
}

/**
 * True when a tracked path's name holds a blocked word. No handle excuse
 * applies: the GitHub URL exemption is for a line of text, not a file name.
 */
function pathHasBlockedWord(path: string, blocked: ReadonlySet<string>): boolean {
  for (const [word] of path.matchAll(WORD)) {
    if (blocked.has(hashWord(word))) return true;
  }
  return false;
}

/** What a blocked word is replaced with in a path a report prints. */
const MASK = "***";

/** The path with each blocked word masked, so a report never repeats it. */
function maskPath(path: string, blocked: ReadonlySet<string>): string {
  return path.replace(WORD, (word) => (blocked.has(hashWord(word)) ? MASK : word));
}

function hasOperatorEmail(text: string): boolean {
  for (const m of text.matchAll(EMAIL)) {
    if (isSshRemote(text, m)) continue;
    if (isReservedDomain(m[1].toLowerCase())) continue;
    return true;
  }
  return false;
}

/** Every rule that fires on one line, each named once. */
function lineRules(
  text: string,
  rules: ReadonlySet<Rule>,
  blocked: ReadonlySet<string>,
): Rule[] {
  const hits: Rule[] = [];
  if (rules.has("blocked-word") && hasBlockedWord(text, blocked)) {
    hits.push("blocked-word");
  }
  if (rules.has("home-path") && HOME_PATH.test(text)) hits.push("home-path");
  if (rules.has("email") && hasOperatorEmail(text)) hits.push("email");
  return hits;
}

/** A match before any excuse is applied. */
interface RawFinding {
  path: string;
  line: number;
  rule: Rule;
  lineSha256: string;
  /** False for a path finding: no allowlist entry can excuse it. */
  excusable: boolean;
}

/**
 * Every match in one file, before excuses. A path whose name holds a blocked
 * word yields one blocked-word match at line 0, whatever the content. A binary
 * file yields one binary-file match and is never read as text; a text file
 * yields one match per line and rule.
 */
function rawFindings(
  path: string,
  data: Buffer,
  rules: ReadonlySet<Rule>,
  blocked: ReadonlySet<string>,
): RawFinding[] {
  const out: RawFinding[] = [];
  if (rules.has("blocked-word") && pathHasBlockedWord(path, blocked)) {
    out.push({ path, line: 0, rule: "blocked-word", lineSha256: "", excusable: false });
  }
  if (data.includes(0)) {
    if (rules.has("binary-file")) {
      out.push({ path, line: 0, rule: "binary-file", lineSha256: "", excusable: true });
    }
    return out;
  }
  data.toString("utf8").split("\n").forEach((text, i) => {
    for (const rule of lineRules(text, rules, blocked)) {
      out.push({ path, line: i + 1, rule, lineSha256: hashLine(text), excusable: true });
    }
  });
  return out;
}

/** The sha256 a finding is excused by: "" for a binary, the line otherwise. */
function excuseKey(e: AllowEntry): string {
  return e.rule === "binary-file" ? "" : e.lineSha256;
}

/**
 * Scans the named files and returns every finding that no allowlist entry
 * excuses. A path finding is never excused. Every finding's path is masked, so
 * no printed or serialised finding repeats a blocked word. An unreadable file
 * throws: the scan fails closed rather than reporting that file as clean.
 */
export function scan(
  fsys: FileSource,
  paths: readonly string[],
  rules: readonly Rule[],
  blocked: ReadonlySet<string>,
  allow: readonly AllowEntry[],
): Finding[] {
  const on = new Set(rules);
  const findings: Finding[] = [];
  for (const path of paths) {
    for (const raw of rawFindings(path, fsys.read(path), on, blocked)) {
      const excused =
        raw.excusable &&
        allow.some(
          (e) =>
            e.path === raw.path &&
            e.rule === raw.rule &&
            excuseKey(e) === raw.lineSha256,
        );
      if (!excused) {
        findings.push({
          path: maskPath(raw.path, blocked),
          line: raw.line,
          rule: raw.rule,
        });
      }
    }
  }
  return findings;
}

/**
 * Checks the allowlist itself. Returns one problem per bad entry; an empty
 * array means the allowlist is sound. Refused: an empty reason, an empty path
 * (it would excuse the rule everywhere), any text-rule excuse that is not one
 * line's SHA-256 (a file-scoped excuse), a binary-file excuse that names a
 * hash, an excuse that matches no tracked line where its rule fires (stale),
 * and a home-path excuse with no evidence or with evidence that names no line
 * where its rule fires with that line hash. A path finding has no line to name,
 * so no row can match it and every row for one is refused.
 */
export function validateAllow(
  allow: readonly AllowEntry[],
  fsys: FileSource,
  paths: readonly string[],
  blocked: ReadonlySet<string>,
): string[] {
  const problems: string[] = [];
  const everyRule = new Set<Rule>(ALL_RULES);
  const raws = paths.flatMap((p) =>
    rawFindings(p, fsys.read(p), everyRule, blocked),
  );
  allow.forEach((e, i) => {
    const at = `allow entry ${i + 1}`;
    if (e.path.trim() === "") {
      problems.push(`${at}: empty path would excuse the rule everywhere`);
    }
    if (e.reason.trim() === "") problems.push(`${at}: empty reason`);
    if (!ALL_RULES.includes(e.rule)) {
      problems.push(`${at}: unknown rule`);
      return;
    }
    if (e.rule === "binary-file") {
      if (e.lineSha256 !== "") {
        problems.push(`${at}: a binary-file excuse is by path only`);
      }
    } else if (!HEX64.test(e.lineSha256)) {
      problems.push(
        `${at}: a ${e.rule} excuse must name one line by SHA-256; a file-scoped excuse is refused`,
      );
    }
    const key = excuseKey(e);
    const matched = raws.some(
      (r) => r.path === e.path && r.rule === e.rule && r.lineSha256 === key,
    );
    if (!matched) {
      problems.push(
        `${at}: matches no tracked line where its rule fires (stale or misplaced)`,
      );
    }
    if (e.rule === "home-path") {
      const evidence = (e.evidence ?? "").trim();
      if (evidence === "") {
        problems.push(
          `${at}: a home-path excuse needs evidence naming the file and line that holds the path`,
        );
      } else {
        const colon = evidence.lastIndexOf(":");
        const file = colon > 0 ? evidence.slice(0, colon) : "";
        const line = colon > 0 ? evidence.slice(colon + 1) : "";
        if (!/^[1-9]\d*$/.test(line)) {
          problems.push(`${at}: evidence must be a path and a line, as path:line`);
        } else if (file !== e.path) {
          problems.push(`${at}: evidence names another file than the excused path`);
        } else if (
          !raws.some(
            (r) =>
              r.path === file &&
              r.line === Number(line) &&
              r.rule === e.rule &&
              r.lineSha256 === key,
          )
        ) {
          problems.push(
            `${at}: evidence names no line where this rule fires with this line hash`,
          );
        }
      }
    }
  });
  return problems;
}

/**
 * The environment git runs in: the caller's, minus every GIT_ variable, so a
 * checkout is read by its own root and not by whatever git dir the caller had.
 */
export function gitEnv(
  extra: Readonly<Record<string, string>> = {},
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const k of Object.keys(env)) {
    if (k.startsWith("GIT_")) delete env[k];
  }
  return { ...env, ...extra };
}

/**
 * The files git would commit in the checkout at root: tracked files and
 * untracked files that are not ignored. Listing through git, not a directory
 * walk, keeps build output and ignored files out of the scan. It works in a
 * linked worktree, where .git is a file, because git resolves that itself.
 */
export function trackedFiles(root: string): string[] {
  const out = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: root, env: gitEnv(), encoding: "utf8", maxBuffer: 256 * 1024 * 1024 },
  );
  return [...new Set(out.split("\0").filter((p) => p !== ""))];
}

/**
 * The directory holding package.json, found by walking up from start. The
 * repository root is found this way, not by a .git directory, because a
 * linked worktree has a .git file.
 */
export function findRepoRoot(start: string): string {
  let dir = start;
  for (;;) {
    if (existsSync(join(dir, "package.json"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) throw new Error(`no package.json above ${start}`);
    dir = parent;
  }
}

/** Scans every file git lists for the checkout at root. */
export function scanTree(
  root: string,
  rules: readonly Rule[],
  blocked: ReadonlySet<string>,
  allow: readonly AllowEntry[],
): Finding[] {
  return scan(diskSource(root), trackedFiles(root), rules, blocked, allow);
}
