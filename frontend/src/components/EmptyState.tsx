import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

/** Quiet, typographic empty state rather than a dashed placeholder card. */
export default function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="border-t border-line/60 py-12">
      <p className="font-serif text-2xl leading-snug text-ink">{title}</p>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink/60">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
