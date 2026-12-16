import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { PublicShell } from "@/components/public-site";
import { articles, engines } from "@/lib/public-content";
import { PublicArticle } from "@/components/public-article";
function article(slug: string[]) {
  if (slug[0] === "features" && slug.length === 2) {
    const e = engines.find((e) => e.slug === slug[1]);
    if (e)
      return {
        title: e.name,
        intro: e.description,
        sections: e.paragraphs.map((text, i) => ({
          title: [e.title, "Evidence and interpretation", "Limits and context"][
            i
          ],
          text,
        })),
      };
  }
  return articles[slug.join("/")];
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const a = article(slug);
  return {
    title: a?.title,
    description: a?.intro,
    openGraph: {
      title: a?.title,
      description: a?.intro,
      url: "/" + slug.join("/"),
    },
    twitter: { card: "summary", title: a?.title, description: a?.intro },
    alternates: { canonical: "/" + slug.join("/") },
  };
}
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  if (
    [
      "overview",
      "traders",
      "consensus",
      "exposure",
      "proof",
      "reports",
      "settings",
    ].includes(slug[0])
  ) {
    const query = new URLSearchParams();
    for (const [k, v] of Object.entries(await searchParams)) {
      if (Array.isArray(v)) v.forEach((x) => query.append(k, x));
      else if (v !== undefined) query.set(k, v);
    }
    redirect(
      "/dashboard" +
        (slug[0] === "overview"
          ? ""
          : "/" + slug.map(encodeURIComponent).join("/")) +
        (query.size ? "?" + query : ""),
    );
  }
  const a = article(slug);
  if (!a) notFound();
  return (
    <PublicShell>
      <PublicArticle
        article={a}
        slug={slug}
        supportEmail={process.env.SUPPORT_EMAIL}
      />
    </PublicShell>
  );
}
