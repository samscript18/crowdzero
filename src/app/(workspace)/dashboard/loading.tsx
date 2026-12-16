export default function Loading() {
  return (
    <div
      className="skeleton-grid"
      aria-label="Loading workspace content"
      aria-busy="true"
    >
      {[1, 2, 3, 4].map((i) => (
        <div className="skeleton" key={i} />
      ))}
    </div>
  );
}
