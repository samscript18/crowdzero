"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";

type Preview = {
  id: string;
  title: string;
  text: string;
  card: string;
  report: string;
};
export function XTestPost() {
  const [rows, setRows] = useState<Preview[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [postUrl, setPostUrl] = useState("");
  const [imageReady, setImageReady] = useState(false);
  const attempted = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/administration/x-test", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok)
          throw Error(
            "Unable to load a post preview. Check administrator and source publishing permissions.",
          );
        const data = await response.json();
        setRows(data.rows);
        setSelectedId(data.rows[0]?.id ?? "");
      } catch (error) {
        if (!controller.signal.aborted)
          setMessage(
            error instanceof Error
              ? error.message
              : "Unable to load post preview.",
          );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);
  const selected = rows.find((row) => row.id === selectedId);
  async function publish() {
    if (!selected || !imageReady || attempted.current) return;
    attempted.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/administration/x-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alertId: selected.id,
          confirm: "PUBLISH_ONE_X_POST",
        }),
      });
      const data = await response.json();
      if (!response.ok)
        throw Error(
          data.error ||
            "X did not confirm the post. Check publishing records before retrying.",
        );
      if (data.status !== "sent" || !/^\d+$/.test(data.postId))
        throw Error(
          "No verified X post ID was returned. Check publishing records.",
        );
      setPostUrl(`https://x.com/i/status/${data.postId}`);
      setMessage("One analysis was published to X.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not confirm publication. Check publishing records before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="admin-record" aria-labelledby="x-test-title">
      <h2 id="x-test-title">Publish one analysis to X</h2>
      <p>
        Preview one real analysis and its image, then publish it to the
        connected platform X account. This does not change automatic publishing
        settings.
      </p>
      {loading ? (
        <p role="status">Loading available analyses…</p>
      ) : selected ? (
        <>
          <label className="workspace-form">
            Analysis
            <select
              value={selectedId}
              disabled={busy || attempted.current}
              onChange={(event) => {
                setImageReady(false);
                setMessage("");
                setSelectedId(event.target.value);
              }}
            >
              {rows.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.title}
                </option>
              ))}
            </select>
          </label>
          <p style={{ whiteSpace: "pre-wrap" }}>{selected.text}</p>
          <img
            key={selected.card}
            src={selected.card}
            onLoad={() => setImageReady(true)}
            onError={() => {
              setImageReady(false);
              setMessage(
                "The report image could not be loaded. Refresh this page before publishing.",
              );
            }}
            alt={`Report image: ${selected.title}`}
            width={1200}
            height={630}
            style={{
              width: "100%",
              maxWidth: 600,
              height: "auto",
              borderRadius: 16,
            }}
          />
          <div className="public-actions">
            <Link href={selected.report} className="button">
              Read analysis
            </Link>
            <button
              className="button primary"
              onClick={() => void publish()}
              disabled={busy || attempted.current || !imageReady}
              aria-busy={busy}
            >
              {busy && (
                <LoaderCircle
                  size={16}
                  className="busy-spinner"
                  aria-hidden="true"
                />
              )}
              {busy
                ? "Publishing…"
                : postUrl
                  ? "Published"
                  : attempted.current
                    ? "Check publishing records"
                    : "Publish this analysis to X"}
            </button>
            {postUrl && (
              <a
                className="button"
                href={postUrl}
                target="_blank"
                rel="noreferrer"
              >
                View published post on X
              </a>
            )}
          </div>
        </>
      ) : (
        !message && (
          <p>
            No recent, unpublished trader-disagreement analyses are available.
            Check existing posts below or wait for the next data update.
          </p>
        )
      )}
      {message && (
        <p role="status" className="status-strip">
          {message}
          {attempted.current && !postUrl && (
            <>
              {" "}
              <a className="text-link" href="/admin/publications">
                Refresh publishing records
              </a>
            </>
          )}
        </p>
      )}
    </section>
  );
}
