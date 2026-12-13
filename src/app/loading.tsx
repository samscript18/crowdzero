export default function Loading() {
  return (
    <main
      className="loading-screen"
      aria-busy="true"
      aria-label="Loading CROWDZERO"
    >
      <div className="brand">
        <span className="brand-mark" />
        CROWDZERO
      </div>
      <div className="loading-orbit" />
      <h1>Following the evidence.</h1>
      <p>Loading your intelligence workspace</p>
      <div className="skeleton-grid">
        {[1, 2, 3, 4].map((i) => (
          <div className="skeleton" key={i} />
        ))}
      </div>
    </main>
  );
}
