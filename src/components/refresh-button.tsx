"use client";
import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
export function RefreshButton({
  onRefresh,
  label = "Refresh",
  disabled = false,
}: {
  onRefresh: () => void | Promise<void>;
  label?: string;
  disabled?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      className="button refresh-button"
      aria-label={label}
      aria-busy={pending}
      disabled={pending || disabled}
      onClick={() =>
        startTransition(async () => {
          await onRefresh();
        })
      }
    >
      <RefreshCw size={15} className={pending ? "busy-spinner" : ""} />
      <span>{pending ? "Refreshing…" : "Refresh"}</span>
    </button>
  );
}
