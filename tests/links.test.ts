import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { PUBLIC_PAGES } from "@/lib/integration-target";

/**
 * A static site has no server to answer a dead link, so a visitor is the first
 * to see a 404. These tests read the source instead: every internal link in the
 * components and pages must name a route that exists, and every #anchor on it
 * must name an id on that route's page. The release check probes PUBLIC_PAGES,
 * so that list must also be exactly the set of pages the site serves.
 *
 * Only href literals are read: `href="/..."` in JSX and `href: "/..."` in the
 * nav arrays. External targets, tel:, mailto: and href="#" are not internal and
 * are skipped by the prefix test.
 */

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const APP = join(SRC, "app");

/** Every file under dir whose name satisfies keep, as sorted absolute paths. */
function filesUnder(dir: string, keep: (name: string) => boolean): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...filesUnder(path, keep));
    } else if (keep(entry.name)) {
      found.push(path);
    }
  }
  return found.sort();
}

/** The route a page.tsx serves: its folder under src/app, "/" for the root. */
function routeOf(pageFile: string): string {
  const folder = relative(APP, dirname(pageFile)).split(sep).join("/");
  return folder === "" ? "/" : `/${folder}`;
}

/** Each route's page file, keyed by route. route.ts handlers are not pages. */
const pageFiles = new Map(
  filesUnder(APP, (name) => name === "page.tsx").map((file) => [
    routeOf(file),
    file,
  ]),
);
const routes = [...pageFiles.keys()].sort();

interface InternalLink {
  /** The file and line that holds the href, for a failure message. */
  where: string;
  href: string;
  /** The route part of href, before any '#'. */
  path: string;
  /** The fragment after '#', or null when the href names none. */
  anchor: string | null;
}

/** Matches an href given as a JSX attribute or as an object property. */
const HREF = /\bhref\s*[=:]\s*(["'])(.*?)\1/g;

/** Every internal href literal in src/**\/*.tsx. */
function internalLinks(): InternalLink[] {
  const links: InternalLink[] = [];
  for (const file of filesUnder(SRC, (name) => name.endsWith(".tsx"))) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(HREF)) {
      const href = match[2];
      if (!href.startsWith("/") || href.startsWith("//")) continue;

      const hash = href.indexOf("#");
      const line = source.slice(0, match.index).split("\n").length;
      links.push({
        where: `${relative(SRC, file)}:${line}`,
        href,
        path: hash < 0 ? href : href.slice(0, hash),
        anchor: hash < 0 ? null : href.slice(hash + 1),
      });
    }
  }
  return links;
}

describe("internal links", () => {
  it("finds the internal links from both href shapes", () => {
    // Guards the extractor itself: a pattern that matched nothing would make
    // the path and anchor checks pass without checking anything.
    const hrefs = internalLinks().map((link) => link.href);

    expect(hrefs).toEqual(
      expect.arrayContaining([
        "/",
        "/contact#volunteer",
        "/about-beavers#ecology",
        "/get-help#technical",
      ]),
    );
  });

  it("names a page that exists for every internal link", () => {
    const dead = internalLinks()
      .filter((link) => !pageFiles.has(link.path))
      .map((link) => `${link.where} links to ${link.href}`);

    expect(dead).toEqual([]);
  });

  it("names an id on the target page for every #anchor", () => {
    const dead = internalLinks()
      .filter((link) => link.anchor !== null)
      .flatMap((link) => {
        const file = pageFiles.get(link.path);
        if (file === undefined) {
          const where = `${link.where} links to ${link.href}`;
          return [`${where}: no page at ${link.path}`];
        }
        const source = readFileSync(file, "utf8");
        const named =
          source.includes(`id="${link.anchor}"`) ||
          source.includes(`id='${link.anchor}'`);
        if (named) return [];
        const where = `${link.where} links to ${link.href}`;
        const page = relative(SRC, file);
        return [`${where}: no id="${link.anchor}" in ${page}`];
      });

    expect(dead).toEqual([]);
  });

  it("lists exactly the site's pages in PUBLIC_PAGES", () => {
    expect([...PUBLIC_PAGES].sort()).toEqual(routes);
  });

  it("does not count the version route handler as a page", () => {
    expect(routes).not.toContain("/version.json");
  });
});
