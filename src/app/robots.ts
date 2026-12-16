import type { MetadataRoute } from "next";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api",
        "/login",
        "/signup",
        "/forgot-password",
        "/reset-password",
        "/verify-email",
        "/auth",
        "/dashboard",
      ],
    },
    ...(process.env.APP_URL
      ? { sitemap: process.env.APP_URL + "/sitemap.xml" }
      : {}),
  };
}
