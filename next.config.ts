import type { NextConfig } from "next";

// Every page is a static shell over a client-side store, so classic static rendering is enough.
const nextConfig: NextConfig = {
  outputFileTracingIncludes: { "/prompt": ["./master-prompt.txt"] },
};

export default nextConfig;
