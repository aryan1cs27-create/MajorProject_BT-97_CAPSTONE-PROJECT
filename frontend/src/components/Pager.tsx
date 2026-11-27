interface PagerProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

/** Discreet pagination set in small caps at the foot of a listing. */
export default function Pager({ page, pageSize, total, onPageChange }: PagerProps) {
  if (total === 0) return null;

  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const hasPrevious = page > 1;
  const hasNext = last < total;

  const buttonClass =
    'text-[11px] font-medium uppercase tracking-[0.16em] text-ink transition-colors hover:text-ink/60 disabled:cursor-default disabled:opacity-30';

  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-ink/45">
        {first}—{last} of {total}
      </p>
      <div className="flex items-center gap-6">
        <button
          type="button"
          className={buttonClass}
          disabled={!hasPrevious}
          onClick={() => onPageChange(page - 1)}
        >
          ← Previous
        </button>
        <button
          type="button"
          className={buttonClass}
          disabled={!hasNext}
          onClick={() => onPageChange(page + 1)}
        >
          Next →
        </button>
      </div>
    </div>
  );
}
