import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable standalone output for Docker deployment
  output: "standalone",
  // Read once, as the config loads, which is the start of `next build`: the
  // Docker build context has no .git and no build argument supplies the build
  // time, so this is the one moment it is knowable. The build replaces each
  // `process.env.NEXT_PUBLIC_BUILD_TIME` it compiles with this value, which is
  // what lets /api/version report it from a running server.
  env: {
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
  },
};

export default nextConfig;
