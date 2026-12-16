import type { NextConfig } from "next";
const config: NextConfig = {
  serverExternalPackages: ["mongodb"],
  poweredByHeader: false,
  async redirects() {
    return [
      ...[
        "traders",
        "consensus",
        "exposure",
        "proof",
        "reports",
        "settings",
      ].map((route) => ({
        source: `/${route}/:path*`,
        destination: `/dashboard/${route}/:path*`,
        permanent: true,
      })),
      { source: "/overview", destination: "/dashboard", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};
export default config;
