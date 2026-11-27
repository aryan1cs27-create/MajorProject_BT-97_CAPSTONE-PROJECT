import { useState } from 'react';

import type { FeedbackInput, FeedbackOutcome, FeedbackVerdict, MatchResult } from '../types';

const OUTCOME_LABELS: Record<FeedbackOutcome, string> = {
  shortlisted: 'Shortlisted',
  applied: 'Applied',
  interview: 'Interview',
  rejected: 'Rejected',
};

const fieldClass =
  'mt-1 w-full border-0 border-b border-line bg-transparent px-0 py-1.5 text-xs text-ink focus:border-ink focus:outline-none';

interface FeedbackPanelProps {
  match: MatchResult;
  busy: boolean;
  error: string | null;
  onSubmit: (payload: FeedbackInput) => Promise<void>;
}

/**
 * Feedback capture against a stored match. The verdict buttons are one-click;
 * relevance, outcome and reason are optional details. Feedback never changes
 * the stored engine score (the backend is append-only).
 */
export default function FeedbackPanel({ match, busy, error, onSubmit }: FeedbackPanelProps) {
  const latest = match.latest_feedback;
  const [open, setOpen] = useState(false);
  const [verdict, setVerdict] = useState<FeedbackVerdict>(latest?.verdict ?? 'helpful');
  const [relevance, setRelevance] = useState(latest?.relevance ? String(latest.relevance) : '');
  const [outcome, setOutcome] = useState<string>(latest?.outcome ?? '');
  const [reason, setReason] = useState(latest?.reason ?? '');

  const pill = (active: boolean) =>
    `border px-3 py-1 text-[11px] uppercase tracking-[0.12em] transition-colors ${
      active
        ? 'border-ink bg-ink text-white'
        : 'border-line bg-white text-ink/70 hover:bg-blush/50'
    }`;

  return (
    <div className="border-t border-line/50 pt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-[10px] uppercase tracking-[0.18em] text-ink/45">Was this useful?</span>
        <button
          type="button"
          disabled={busy}
          onClick={() => void onSubmit({ verdict: 'helpful' })}
          className={pill(latest?.verdict === 'helpful')}
        >
          Helpful
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void onSubmit({ verdict: 'not_relevant' })}
          className={pill(latest?.verdict === 'not_relevant')}
        >
          Not relevant
        </button>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="text-[11px] text-ink/55 underline decoration-line underline-offset-4 hover:text-ink"
        >
          {open ? 'Hide details' : 'Add details'}
        </button>

        {latest && (
          <span className="text-[11px] text-ink/45">
            Recorded: {latest.verdict === 'helpful' ? 'Helpful' : 'Not relevant'}
            {latest.relevance ? ` · ${latest.relevance}/5` : ''}
            {latest.outcome ? ` · ${OUTCOME_LABELS[latest.outcome]}` : ''}
          </span>
        )}
        {busy && <span className="text-[11px] text-ink/45">Saving…</span>}
      </div>

      {error && <p className="mt-1 text-xs text-ink">{error}</p>}

      {open && (
        <div className="mt-3 grid gap-4 border-t border-line/40 pt-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-[10px] uppercase tracking-[0.14em] text-ink/50">
            Verdict
            <select
              value={verdict}
              onChange={(event) => setVerdict(event.target.value as FeedbackVerdict)}
              className={fieldClass}
            >
              <option value="helpful">Helpful</option>
              <option value="not_relevant">Not relevant</option>
            </select>
          </label>
          <label className="block text-[10px] uppercase tracking-[0.14em] text-ink/50">
            Relevance (1–5)
            <select
              value={relevance}
              onChange={(event) => setRelevance(event.target.value)}
              className={fieldClass}
            >
              <option value="">Not rated</option>
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[10px] uppercase tracking-[0.14em] text-ink/50">
            Outcome
            <select
              value={outcome}
              onChange={(event) => setOutcome(event.target.value)}
              className={fieldClass}
            >
              <option value="">Not tracked</option>
              {(Object.keys(OUTCOME_LABELS) as FeedbackOutcome[]).map((value) => (
                <option key={value} value={value}>
                  {OUTCOME_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[10px] uppercase tracking-[0.14em] text-ink/50">
            Reason (optional)
            <input
              value={reason}
              maxLength={500}
              onChange={(event) => setReason(event.target.value)}
              placeholder="e.g. strong skill alignment"
              className={`${fieldClass} placeholder:text-ink/35`}
            />
          </label>
          <div className="sm:col-span-2 lg:col-span-4">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void onSubmit({
                  verdict,
                  relevance: relevance ? Number(relevance) : null,
                  outcome: (outcome || null) as FeedbackOutcome | null,
                  reason: reason.trim() ? reason.trim() : null,
                }).then(() => setOpen(false))
              }
              className="bg-ink px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-white transition-colors hover:bg-ink/90 disabled:opacity-50"
            >
              Save feedback
            </button>
            <span className="ml-3 text-[11px] text-ink/40">
              Stored alongside the match; the score itself never changes.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
