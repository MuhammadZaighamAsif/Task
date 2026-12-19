import type { NextConfig } from "next";

/**
 * Baseline security headers for every response. The Content-Security-Policy is
 * not set here: src/proxy.ts sets it (as report-only until CSP_ENFORCE=true).
 * It has no per-request nonce on purpose, so the public pages can stay cached.
 */
const securityHeaders = [
  // Browsers must not guess content types (blocks MIME-sniffing attacks on uploads/exports).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // The app is never meant to be embedded in another site (clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  // Don't leak full URLs (which can contain ids) to other sites.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The product needs none of these powerful browser features.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  // HTTPS only (ignored on http://localhost).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // Cache Components is off: nearly every page is per-user (session, plan,
  // owned data), so classic dynamic rendering is the simpler, safer fit.
  cacheComponents: false,
  // Don't advertise the framework in a response header.
  poweredByHeader: false,
  // Hide the floating Next.js dev badge in development (errors still show).
  devIndicators: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
