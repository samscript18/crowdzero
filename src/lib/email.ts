export async function sendAccountEmail(
  to: string,
  subject: string,
  url: string,
) {
  const key = process.env.BREVO_API_KEY,
    from = process.env.EMAIL_FROM;
  if (!key || !from) throw new Error("Transactional email is not configured");
  const safe = new URL(url);
  const origin = new URL(
    process.env.BETTER_AUTH_URL ||
      process.env.APP_URL ||
      "http://localhost:3000",
  );
  if (safe.origin !== origin.origin)
    throw new Error("Invalid email link origin");
  const escape = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll('"', "&quot;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      sender: { email: from, name: process.env.EMAIL_FROM_NAME || "CROWDZERO" },
      to: [{ email: to }],
      subject: `${subject} · CROWDZERO`,
      textContent: `${subject}\n\n${url}\n\nIf you did not request this, ignore this email.`,
      htmlContent: `<div style="font-family:Arial,sans-serif;background:#f7f8f2;padding:40px;color:#19211a"><strong>CROWDZERO</strong><h1>${escape(subject)}</h1><p>Use this secure link to continue with your account.</p><a href="${escape(url)}" style="background:#d8ff62;padding:14px;color:#19211a">${escape(subject)}</a><p>If you did not request this, ignore this email.</p></div>`,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Transactional email delivery failed");
}
