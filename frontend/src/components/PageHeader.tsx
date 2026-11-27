import type { ReactNode } from 'react';

interface PageHeaderProps {
  kicker?: string;
  title: string;
  standfirst?: string;
  meta?: ReactNode;
  children?: ReactNode;
}

/**
 * Editorial masthead: small tracked label, large serif thesis and a
 * restrained standfirst. Every page opens with one, but composition varies.
 */
export default function PageHeader({
  kicker,
  title,
  standfirst,
  meta,
  children,
}: PageHeaderProps) {
  return (
    <header className="border-b border-line/60 pb-8">
      {kicker && (
        <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-ink/55">{kicker}</p>
      )}
      <h1 className="mt-4 max-w-4xl font-serif text-[clamp(2.35rem,6vw,4.35rem)] leading-[1.02] tracking-[-0.01em] text-ink">
        {title}
      </h1>
      {standfirst && (
        <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-ink/70">{standfirst}</p>
      )}
      {meta && <div className="mt-6">{meta}</div>}
      {children}
    </header>
  );
}
