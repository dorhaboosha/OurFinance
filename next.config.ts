import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { SECURITY_HEADERS } from "./src/config/security-headers";

const nextConfig: NextConfig = {
  // Next.js 16 defaults; both become mandatory in the next major version.
  cacheComponents: true,
  partialPrefetching: true,
  // No "x-powered-by: Next.js": nothing to gain from telling.
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  // Browsers may still ask for /favicon.ico; answer with the icon made from the logo
  // (spec 19), rather than a 404.
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/icons/favicon-32.png" }];
  },
};

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

export default withNextIntl(nextConfig);
