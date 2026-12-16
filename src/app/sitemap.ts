import type { MetadataRoute } from "next";
import { articles, engines } from "@/lib/public-content";
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_URL;
  if (!base) return [];
  return [
    "",
    ...Object.keys(articles),
    ...engines.map((e) => "features/" + e.slug),
  ].map((path) => ({ url: base + "/" + path }));
}
