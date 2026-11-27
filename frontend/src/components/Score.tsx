import { formatScore } from '../lib/format';

interface ScoreProps {
  value: number;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  label?: string;
  className?: string;
}

const SIZES = {
  sm: 'text-lg',
  md: 'text-3xl',
  lg: 'text-5xl',
  xl: 'text-[clamp(4rem,10vw,7rem)] leading-[0.85]',
} as const;

/** A typographic score, not a gauge: serif numeral with a small percent sign. */
export default function Score({ value, size = 'md', label, className = '' }: ScoreProps) {
  return (
    <p className={`flex items-baseline gap-1 font-serif text-ink ${SIZES[size]} ${className}`}>
      <span className="tabular-nums">{formatScore(value)}</span>
      <span className="font-sans text-[0.4em] font-normal tracking-wide text-ink/50">%</span>
      {label && (
        <span className="ml-2 self-center font-sans text-[10px] uppercase tracking-[0.18em] text-ink/50">
          {label}
        </span>
      )}
    </p>
  );
}

/** Hairline match indicator. */
export function ScoreBar({ value, className = '' }: { value: number; className?: string }) {
  const width = Math.min(Math.max(value, 0), 100);
  return (
    <div
      role="presentation"
      className={`h-px w-full bg-line/60 ${className}`}
      aria-hidden="true"
    >
      <div
        className={`h-px ${width >= 60 ? 'bg-sage' : 'bg-ink'}`}
        style={{ width: `${Math.max(width, 1)}%` }}
      />
    </div>
  );
}
