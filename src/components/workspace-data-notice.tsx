"use client";
import { useWorkspace } from "./workspace-shell";
import Link from "next/link";
import { Activity, Radio } from "lucide-react";
import type { WorkspaceDataState } from "@/lib/workspace-state";
export function WorkspaceDataNotice({
  state,
  syncedAt,
}: {
  state: WorkspaceDataState;
  syncedAt?: string | null;
}) {
  const { user } = useWorkspace();
  return (
    <div
      className={`status-strip ${state.kind === "unavailable" ? "error" : ["ready", "zero"].includes(state.kind) ? "" : "warn"}`}
      role={state.kind === "unavailable" ? "alert" : "status"}
    >
      {state.kind === "unavailable" ? (
        <Activity size={13} />
      ) : (
        <Radio size={13} />
      )}
      <span>
        <strong>{state.title}.</strong> {state.description}
        {state.measured && syncedAt && (
          <>
            {" "}
            Last updated:{" "}
            {new Date(syncedAt).toLocaleString("en-GB", {
              timeZone: "UTC",
            })}{" "}
            UTC.
          </>
        )}
      </span>
      {user?.role === "ADMIN" && (
        <Link href="/dashboard/source-status">Data status</Link>
      )}
    </div>
  );
}
