export default function NotFound() {
  return (
    <main className="loading-screen">
      <span className="eyebrow">404 · OFF THE MAP</span>
      <h1>No signal here.</h1>
      <p>This page or report doesn’t exist.</p>
      <a className="button primary" href="/">
        Back to overview
      </a>
    </main>
  );
}
