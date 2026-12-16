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
export async function xIdentity(
  accessToken: string,
  transport: typeof fetch = fetch,
) {
  const response = await transport(
    "https://api.x.com/2/users/me?user.fields=confirmed_email,profile_image_url",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok) return null;
  const { data } = await response.json();
  if (
    typeof data?.id !== "string" ||
    !/^\d+$/.test(data.id) ||
    typeof data.confirmed_email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.confirmed_email)
  )
    return null;
  return {
    user: {
      id: data.id,
      name: typeof data.name === "string" ? data.name : "X user",
      email: data.confirmed_email,
      emailVerified: true,
      image: data.profile_image_url,
    },
    data: { data },
  };
}
