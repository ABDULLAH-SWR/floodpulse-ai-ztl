import type { NextConfig } from "next";

// Every page is a static shell over a client-side store, so classic static rendering is enough.
const nextConfig: NextConfig = {
  outputFileTracingIncludes: { "/prompt": ["./master-prompt.txt"] },
  // Tailwind 4 is compiled by this loader. Without it, @apply and utility classes are dropped.
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
