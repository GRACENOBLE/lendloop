import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
  },
};

export default withSentryConfig(nextConfig, {
  org: "asiimwe-noble",
  project: "lendloop",
  // Uploads source maps for readable production stack traces. Builds without the
  // token (local, CI) skip the upload; never commit it.
  authToken: process.env.SENTRY_AUTH_TOKEN,
  // Print upload logs only in CI.
  silent: !process.env.CI,
  widenClientFileUpload: true,
  sourcemaps: {
    // Uploaded maps are removed from the build output, so they are never served.
    delete: true,
  },
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
  },
});
