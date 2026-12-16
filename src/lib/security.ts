import { createHmac, timingSafeEqual } from "node:crypto";
export function equal(a: string, b: string) {
  const aa = Buffer.from(a),
    bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}
export function verifyTelegramSecret(header: string, secret: string) {
  return !!secret && equal(header, secret);
}
export function authorized(request: Request, kind: "admin" | "cron" = "admin") {
  const secret =
    kind === "cron" ? process.env.CRON_SECRET : process.env.ADMIN_TOKEN;
  return (
    !!secret &&
    equal(request.headers.get("authorization") ?? "", `Bearer ${secret}`)
  );
}
export function verifySignature(
  header: string,
  raw: string,
  secret: string,
  now = Date.now(),
) {
  if (!secret) return false;
  const pairs = header.split(",").map((s) => s.trim().split("=")),
    t = Number(pairs.find(([k]) => k === "t")?.[1]);
  if (!Number.isInteger(t) || Math.abs(now / 1000 - t) > 300) return false;
  const expected = createHmac("sha256", secret)
    .update(`${t}.${raw}`)
    .digest("hex");
  return pairs
    .filter(([k]) => k === "v1")
    .some(([, s]) => !!s && equal(s, expected));
}
export function safeUrl(value: string | null | undefined) {
  try {
    const u = new URL(value ?? "");
    return ["https:", "http:"].includes(u.protocol) ? u.toString() : null;
  } catch {
    return null;
  }
}
export function plainText(value: string) {
  return value
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}
