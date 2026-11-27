import type { ReactNode } from 'react';

interface AlertProps {
  kind: 'success' | 'error' | 'note';
  children: ReactNode;
}

/** Inline editorial notice — a thin rule, no coloured card. */
export default function Alert({ kind, children }: AlertProps) {
  const accent = kind === 'error' ? 'text-ink' : kind === 'success' ? 'text-sage' : 'text-ink/70';

  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`border-y border-line/60 py-3 text-sm leading-relaxed ${accent}`}
    >
      {kind === 'error' && <span className="mr-2 font-medium uppercase tracking-[0.14em]">Notice</span>}
      {children}
    </div>
  );
}
