"use client";
import { useState } from "react";
import { safeUrl } from "@/lib/public-utils";
export function EntityAvatar({
  src,
  name,
  asset = false,
  className = "",
}: {
  src?: string | null;
  name: string;
  asset?: boolean;
  className?: string;
}) {
  const url = safeUrl(src);
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span
      className={`${asset ? "asset-icon" : "trader-avatar"} entity-avatar ${className}`}
    >
      {url && failed !== url ? (
        <img
          src={url}
          alt={name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(url)}
        />
      ) : (
        <span aria-hidden="true">
          {asset
            ? name.slice(0, 2)
            : name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((n) => n[0])
                .join("")}
        </span>
      )}
    </span>
  );
}
