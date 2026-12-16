export function hasPasswordAccount(accounts: { providerId: string }[]) {
  return accounts.some((a) => a.providerId === "credential");
}
export function safeAccountRedirect(value: string | undefined) {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\r\n]/.test(value)
  )
    return "/dashboard";
  return value;
}
export async function xProfile(
  accessToken: string,
  transport: typeof fetch = fetch,
) {
  let response = await transport(
    process.env.X_AUTH_REQUEST_EMAIL === "true"
      ? "https://api.x.com/2/users/me?user.fields=confirmed_email,profile_image_url"
      : "https://api.x.com/2/users/me?user.fields=profile_image_url",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (
    process.env.X_AUTH_REQUEST_EMAIL === "true" &&
    [400, 403].includes(response.status)
  )
    response = await transport(
      "https://api.x.com/2/users/me?user.fields=profile_image_url",
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10000),
      },
    );
  if (!response.ok) return null;
  const { data } = await response.json();
  if (typeof data?.id !== "string" || !/^\d+$/.test(data.id)) return null;
  const email =
    typeof data.confirmed_email === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.confirmed_email)
      ? data.confirmed_email
      : undefined;
  return {
    id: data.id,
    name: typeof data.name === "string" ? data.name : "X user",
    image: data.profile_image_url,
    email,
  };
}
export async function xIdentity(
  accessToken: string,
  transport: typeof fetch = fetch,
) {
  const profile = await xProfile(accessToken, transport);
  if (!profile?.email) return null;
  return {
    user: {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      emailVerified: true,
      image: profile.image,
    },
    data: { data: { id: profile.id } },
  };
}
