"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
export function Pagination({
  page,
  total,
  size = 12,
  onChange,
  busy = false,
  hasNext,
  label = "results",
}: {
  page: number;
  total?: number;
  size?: number;
  onChange: (page: number) => void;
  busy?: boolean;
  hasNext?: boolean;
  label?: string;
}) {
  const pages =
    total === undefined ? undefined : Math.max(1, Math.ceil(total / size));
  if (pages === 1 || total === 0) return null;
  return (
    <nav className="pagination" aria-label={`${label} pagination`}>
      <span className="pagination-summary" role="status">
        {total === undefined
          ? `Page ${page}`
          : `${(page - 1) * size + 1}–${Math.min(page * size, total)} of ${total} ${label}`}
      </span>
      <div className="pagination-controls">
        <button
          className="button small"
          disabled={busy || page <= 1}
          onClick={() => onChange(page - 1)}
          aria-label={`Previous ${label} page`}
        >
          <ChevronLeft size={15} /> Previous
        </button>
        <span className="page-number">
          {page}
          {pages ? ` / ${pages}` : ""}
        </span>
        <button
          className="button small"
          disabled={busy || (pages ? page >= pages : !hasNext)}
          onClick={() => onChange(page + 1)}
          aria-label={`Next ${label} page`}
        >
          Next <ChevronRight size={15} />
        </button>
      </div>
    </nav>
  );
}
