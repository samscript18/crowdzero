"use client";
export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <section className="empty" role="alert">
      <h1>Workspace content is unavailable.</h1>
      <p>
        The request could not be completed. No unavailable measurements are
        shown as zero.
      </p>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
