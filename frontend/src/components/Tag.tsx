import type { ReactNode } from 'react';

type TagTone = 'default' | 'matched' | 'missing' | 'preferred' | 'muted';

const TONES: Record<TagTone, string> = {
  default: 'border-line/80 text-ink/75',
  matched: 'border-transparent bg-blush text-ink',
  missing: 'border-line/80 bg-white text-ink/55',
  preferred: 'border-dashed border-line text-ink/60',
  muted: 'border-transparent bg-blush/60 text-ink/65',
};

/** Small, restrained label used for skills, filters and metadata. */
export default function Tag({
  children,
  tone = 'default',
  title,
}: {
  children: ReactNode;
  tone?: TagTone;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center whitespace-nowrap border px-2 py-0.5 text-[11px] leading-5 tracking-[0.02em] ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
