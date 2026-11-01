import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A static export: `next build` writes every page and version.json to out/,
  // which Firebase Hosting serves. There is no server, so no route that needs one.
  output: "export",
  images: { unoptimized: true },
  // Read once, as the config loads, which is the start of `next build`. The
  // build replaces each `process.env.NEXT_PUBLIC_BUILD_TIME` it compiles with
  // this value, which is what lets version.json report when the build ran.
  env: {
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
  },
};

export default nextConfig;
