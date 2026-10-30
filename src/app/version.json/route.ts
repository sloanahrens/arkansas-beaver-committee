import { NextResponse } from "next/server";

import { readVersionInfo } from "@/lib/version";

// Emitted once, at `next build`, as the static file version.json. The commit
// and build time belong to the build, so freezing them at build time is exactly
// what this route is for; the static site has no server to ask at request time.
export const dynamic = "force-static";

/**
 * What the build knows about itself: the commit it was built from and when.
 * Each is null when its variable is unset or not shaped like what it claims to
 * be. The two are spelled out as `process.env.NAME` so the build can replace
 * the expressions with the values it baked in, and so no other variable can
 * reach the file.
 */
export async function GET() {
  const { commit, builtAt } = readVersionInfo({
    GIT_SHA: process.env.GIT_SHA,
    NEXT_PUBLIC_BUILD_TIME: process.env.NEXT_PUBLIC_BUILD_TIME,
  });
  return NextResponse.json({ commit, builtAt });
}
