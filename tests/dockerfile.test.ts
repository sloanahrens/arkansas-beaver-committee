import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

// The image files are read as text: no image is built here.
const read = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../${name}`, import.meta.url)), "utf8");

/** The directives of a file: its non-blank, non-comment lines, trimmed. */
const lines = (text: string) =>
  text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));

const DOCKERFILE = lines(read("Dockerfile"));
const NGINX_RAW = read("nginx.conf");
const NGINX = lines(NGINX_RAW);
const IGNORE = lines(read(".dockerignore"));
const FROM = DOCKERFILE.filter((l) => l.startsWith("FROM "));
const TRY_FILES = NGINX.find((l) => l.startsWith("try_files ")) ?? "";
// A missing block reads as no lines, so the cache row fails rather than passes.
const CACHE = lines(NGINX_RAW.match(/location \/_next\/static\/ \{([^}]*)\}/)?.[1] ?? "");

describe("Dockerfile", () => {
  it("builds on node:22-alpine", () => expect(FROM[0]).toBe("FROM node:22-alpine AS build"));
  it("serves from a pinned nginx-unprivileged alpine tag", () =>
    expect(FROM[1]).toMatch(/^FROM nginxinc\/nginx-unprivileged:\d+\.\d+\.\d+-alpine$/));
  it("copies the build's out directory into the nginx web root", () =>
    expect(DOCKERFILE).toContain("COPY --from=build /app/out /usr/share/nginx/html"));
  it("exposes port 8080", () => expect(DOCKERFILE).toContain("EXPOSE 8080"));
  it("runs as the unprivileged user", () => expect(DOCKERFILE).toContain("USER 101"));
});

describe("nginx.conf", () => {
  it("listens on port 8080", () => expect(NGINX).toContain("listen 8080;"));
  it("resolves a clean URL to its .html file or directory index", () =>
    expect(TRY_FILES).toMatch(/^try_files \$uri \$uri\.html \$uri\/index\.html[ ;]/));
  it("answers a missing path with a real 404", () => expect(TRY_FILES).toMatch(/ =404;$/));
  it("caches /_next/static/ for a year, immutable", () =>
    expect(CACHE).toContain('add_header Cache-Control "public, max-age=31536000, immutable";'));
});

describe(".dockerignore", () => {
  it.each(["node_modules", ".next", "out", ".git", "deploy"])("leaves %s out of the context", (entry) =>
    expect(IGNORE).toContain(entry));
});
