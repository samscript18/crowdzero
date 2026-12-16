/** Best-effort labels from saved browser metadata, never a claimed hardware identity. */
export function sessionDevice(userAgent?: string | null) {
  const ua = userAgent || "";
  const mobile = /iPhone|Android.+Mobile|Windows Phone/i.test(ua);
  const tablet = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua);
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\/|FxiOS\//.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Unknown browser";
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Macintosh|Mac OS X/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : "Unknown device";
  return {
    name: ua ? `${browser} on ${os}` : "Device details unavailable",
    type: tablet ? "tablet" : mobile ? "phone" : "computer",
  };
}
export function sessionLocation(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const location = value as Record<string, unknown>;
  const parts = [location.city, location.region, location.country].filter(
    (part): part is string => typeof part === "string" && !!part.trim(),
  );
  return parts.length ? [...new Set(parts)].join(", ") : null;
}
