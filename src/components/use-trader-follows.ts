"use client";
import { useEffect, useRef, useState } from "react";

type FollowResult =
  | { status: "saved"; following: boolean }
  | { status: "failed" | "ignored" | "unauthorized" | "account-required" };
export function useTraderFollows() {
  const [follows, setFollows] = useState<number[]>([]);
  const [pending, setPending] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const current = useRef<number[]>([]);
  const inFlight = useRef(new Set<number>());
  const ready = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    ready.current = false;
    setLoading(true);
    setLoadError(false);
    async function load() {
      try {
        const ids: number[] = [];
        const cursors = new Set<string>();
        let cursor: string | null = null;
        do {
          const query = new URLSearchParams({ view: "ids" });
          if (cursor) query.set("cursor", cursor);
          const response = await fetch(`/api/user/following?${query}`, {
            signal: controller.signal,
            cache: "no-store",
          });
          if (!response.ok) throw Error("Could not load follows");
          const data = await response.json();
          if (!Array.isArray(data.rows))
            throw Error("Invalid follows response");
          for (const row of data.rows) {
            const id = Number(row.id);
            if (Number.isSafeInteger(id)) ids.push(id);
          }
          cursor =
            typeof data.next === "string" && data.next ? data.next : null;
          if (cursor && cursors.has(cursor))
            throw Error("Repeated follows cursor");
          if (cursor) cursors.add(cursor);
        } while (cursor);
        if (controller.signal.aborted) return;
        current.current = [...new Set(ids)];
        setFollows(current.current);
        ready.current = true;
      } catch {
        if (!controller.signal.aborted) setLoadError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [revision]);

  function apply(id: number, following: boolean) {
    current.current = following
      ? [...new Set([...current.current, id])]
      : current.current.filter((value) => value !== id);
    setFollows(current.current);
  }
  async function toggleFollow(id: number): Promise<FollowResult> {
    if (!ready.current || inFlight.current.has(id))
      return { status: "ignored" };
    const wasFollowing = current.current.includes(id);
    inFlight.current.add(id);
    setPending(new Set(inFlight.current));
    apply(id, !wasFollowing);
    try {
      const response = await fetch("/api/user/following", {
        method: wasFollowing ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: String(id) }),
      });
      if (!response.ok) {
        apply(id, wasFollowing);
        return {
          status:
            response.status === 401
              ? "unauthorized"
              : response.status === 409
                ? "account-required"
                : "failed",
        };
      }
      return { status: "saved", following: !wasFollowing };
    } catch {
      // Roll back only this trader, preserving other simultaneous changes.
      apply(id, wasFollowing);
      return { status: "failed" };
    } finally {
      inFlight.current.delete(id);
      setPending(new Set(inFlight.current));
    }
  }
  return {
    follows,
    pending,
    loading,
    loadError,
    toggleFollow,
    retry: () => setRevision((value) => value + 1),
  };
}
