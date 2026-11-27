/** Shared editorial formatting helpers (no data is invented here). */

const PERIOD_LABEL: Record<string, string> = {
  hourly: 'an hour',
  daily: 'a day',
  weekly: 'a week',
  monthly: 'a month',
  yearly: 'a year',
};

export function formatDate(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString();
}

export function formatLongDate(value: Date = new Date()): string {
  return value.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Salary exactly as advertised: the provider's currency and period are kept. */
export function formatSalary(job: {
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string | null;
  salary_period?: string | null;
}): string {
  const { salary_min: min, salary_max: max } = job;
  if (min == null && max == null) return '';
  const currency = job.salary_currency || 'INR';
  const compact = (value: number) => {
    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency,
        maximumFractionDigits: 0,
      }).format(value);
    } catch {
      return `${currency} ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value)}`;
    }
  };
  const range =
    min != null && max != null
      ? `${compact(min)} – ${compact(max)}`
      : min != null
        ? `from ${compact(min)}`
        : `up to ${compact(max as number)}`;
  const period = job.salary_period ? PERIOD_LABEL[job.salary_period.toLowerCase()] : null;
  return period ? `${range} ${period}` : range;
}

export function formatSalaryCompact(job: {
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string | null;
  salary_period?: string | null;
}): string {
  return formatSalary(job);
}

/** Decimal match score, one decimal place and no trailing ".0". */
export function formatScore(score: number): string {
  const rounded = Math.round(score * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${formatScore(value)}%`;
}

/** Editorial eyebrow label, e.g. "27 November 2026 · 14 opportunities". */
export function joinMeta(parts: (string | null | undefined | false)[]): string {
  return parts.filter(Boolean).join(' · ');
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}
