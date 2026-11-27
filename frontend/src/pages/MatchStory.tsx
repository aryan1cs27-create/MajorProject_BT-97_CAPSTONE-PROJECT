import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import Alert from '../components/Alert';
import FeedbackPanel from '../components/FeedbackPanel';
import Score, { ScoreBar } from '../components/Score';
import Tag from '../components/Tag';
import { ApiError, api } from '../services/api';
import { formatDate, formatPercent, formatSalary, joinMeta, pluralize } from '../lib/format';
import type {
  FeedbackInput,
  ImprovementPlan,
  Job,
  MatchExplanation,
  MatchResult,
  PlanActivity,
  ResumeSuggestion,
  ResumeSuggestions,
  SkillGapItem,
  SkillGapResponse,
} from '../types';

interface DetailState<T> {
  loading: boolean;
  error: string | null;
  data: T | null;
}

const idle: DetailState<never> = { loading: false, error: null, data: null };

const PRIORITY_LABELS: Record<string, string> = {
  high: 'High priority',
  medium: 'Medium priority',
  low: 'Low priority',
  none: 'Already matched',
};

const SUGGESTION_LABELS: Record<string, string> = {
  highlight: 'Highlight',
  strengthen: 'Strengthen',
  quantify: 'Quantify',
  clarify: 'Clarify',
  keyword: 'Keyword',
};

const ACTIVITY_SECTIONS: { key: 'start_now' | 'practice_next' | 'consider_later'; label: string }[] = [
  { key: 'start_now', label: 'Start now' },
  { key: 'practice_next', label: 'Practice next' },
  { key: 'consider_later', label: 'Consider later' },
];

function messageOf(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function SectionHead({
  number,
  title,
  note,
}: {
  number: string;
  title: string;
  note?: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line/60 pb-4">
      <div className="flex items-baseline gap-4">
        <span className="text-[10px] uppercase tracking-[0.18em] text-ink/35">{number}</span>
        <h2 className="font-serif text-3xl leading-tight text-ink sm:text-4xl">{title}</h2>
      </div>
      {note && <p className="text-[10px] uppercase tracking-[0.14em] text-ink/40">{note}</p>}
    </div>
  );
}

function DetailPlaceholder({ label }: { label: string }) {
  return (
    <p className="animate-pulse py-4 text-sm text-ink/40" aria-busy="true">
      Reading the {label}…
    </p>
  );
}

function DetailError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert kind="error">
      {message}{' '}
      <button type="button" onClick={onRetry} className="underline underline-offset-4">
        Try again
      </button>
    </Alert>
  );
}

function ActivityList({ activities }: { activities: PlanActivity[] }) {
  if (activities.length === 0) return null;
  return (
    <ul className="space-y-5">
      {activities.map((activity, index) => (
        <li key={`${activity.title}-${index}`} className="border-l border-line/60 pl-4">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-[10px] uppercase tracking-[0.14em] text-ink/35">
              {activity.type}
            </span>
            <h4 className="font-serif text-xl leading-snug text-ink">{activity.title}</h4>
          </div>
          <p className="mt-1 text-sm leading-relaxed text-ink/65">{activity.detail}</p>
          {activity.estimate && (
            <p className="mt-1 text-xs italic text-ink/40">{activity.estimate}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

function GapItems({ items }: { items: SkillGapItem[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-ink/45">No skills in this section for this role.</p>;
  }
  return (
    <ul className="mt-4 space-y-5">
      {items.map((item) => (
        <li key={`${item.requirement}-${item.skill}`} className="border-b border-line/40 pb-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
            <h4 className="font-serif text-xl leading-snug text-ink">{item.skill}</h4>
            <Tag tone={item.status === 'matched' ? 'matched' : item.status === 'related' ? 'preferred' : 'missing'}>
              {item.status === 'matched' ? 'matched' : item.status === 'related' ? 'related' : 'missing'}
            </Tag>
            {item.status !== 'matched' && (
              <span className="text-[10px] uppercase tracking-[0.12em] text-ink/40">
                {PRIORITY_LABELS[item.priority] ?? item.priority}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink/65">{item.explanation}</p>
          {item.related_resume_skills.length > 0 && (
            <p className="mt-2 text-xs leading-relaxed text-ink/45">
              Related in your resume (not counted as a match): {item.related_resume_skills.join(', ')}
            </p>
          )}
          {item.suggested_action && (
            <p className="mt-2 text-xs leading-relaxed text-ink/60">
              Next step — {item.suggested_action}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

function SuggestionItem({ suggestion }: { suggestion: ResumeSuggestion }) {
  return (
    <li className="border-b border-line/40 pb-5">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
        <span className="text-[10px] uppercase tracking-[0.14em] text-ink/40">
          {SUGGESTION_LABELS[suggestion.category] ?? suggestion.category}
        </span>
        <h4 className="font-serif text-xl leading-snug text-ink">{suggestion.title}</h4>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-ink/65">{suggestion.detail}</p>
      <p className="mt-2 text-xs leading-relaxed text-ink/45">Verify first — {suggestion.verify}</p>
    </li>
  );
}

export default function MatchStory() {
  const { matchId } = useParams();
  const id = Number(matchId);

  const [match, setMatch] = useState<MatchResult | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [matchState, setMatchState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [matchError, setMatchError] = useState<string | null>(null);

  const [explanation, setExplanation] = useState<DetailState<MatchExplanation>>(idle);
  const [gaps, setGaps] = useState<DetailState<SkillGapResponse>>(idle);
  const [plan, setPlan] = useState<DetailState<ImprovementPlan>>(idle);
  const [suggestions, setSuggestions] = useState<DetailState<ResumeSuggestions>>(idle);

  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const loadExplanation = useCallback(async (match: number) => {
    setExplanation({ loading: true, error: null, data: null });
    try {
      const data = await api.getMatchExplanation(match);
      setExplanation({ loading: false, error: null, data });
    } catch (error) {
      setExplanation({ loading: false, error: messageOf(error, 'Could not read the explanation.'), data: null });
    }
  }, []);

  const loadGaps = useCallback(async (match: number) => {
    setGaps({ loading: true, error: null, data: null });
    try {
      const data = await api.getMatchSkillGaps(match);
      setGaps({ loading: false, error: null, data });
    } catch (error) {
      setGaps({ loading: false, error: messageOf(error, 'Could not read the skill gaps.'), data: null });
    }
  }, []);

  const loadPlan = useCallback(async (match: number) => {
    setPlan({ loading: true, error: null, data: null });
    try {
      const data = await api.getImprovementPlan(match);
      setPlan({ loading: false, error: null, data });
    } catch (error) {
      setPlan({ loading: false, error: messageOf(error, 'Could not read the improvement plan.'), data: null });
    }
  }, []);

  const loadSuggestions = useCallback(async (match: number) => {
    setSuggestions({ loading: true, error: null, data: null });
    try {
      const data = await api.getResumeSuggestions(match);
      setSuggestions({ loading: false, error: null, data });
    } catch (error) {
      setSuggestions({
        loading: false,
        error: messageOf(error, 'Could not read the resume suggestions.'),
        data: null,
      });
    }
  }, []);

  const loadMatch = useCallback(async () => {
    if (!Number.isFinite(id) || id <= 0) {
      setMatchState('error');
      setMatchError('That match reference is not valid.');
      return;
    }
    setMatchState('loading');
    setMatchError(null);
    try {
      const data = await api.getMatch(id);
      setMatch(data);
      setMatchState('ready');
      if (data.job) {
        setJob(data.job);
      } else {
        api
          .getJob(data.job_id)
          .then(setJob)
          .catch(() => setJob(null));
      }
      void loadExplanation(id);
      void loadGaps(id);
      void loadPlan(id);
      void loadSuggestions(id);
    } catch (error) {
      setMatchState('error');
      setMatchError(messageOf(error, 'Could not open this match.'));
    }
  }, [id, loadExplanation, loadGaps, loadPlan, loadSuggestions]);

  useEffect(() => {
    void loadMatch();
  }, [loadMatch]);

  const submitFeedback = async (payload: FeedbackInput) => {
    if (!match) return;
    setFeedbackBusy(true);
    setFeedbackError(null);
    try {
      const event = await api.submitFeedback(match.id, payload);
      setMatch({ ...match, latest_feedback: event });
    } catch (error) {
      setFeedbackError(messageOf(error, 'Could not save your feedback.'));
    } finally {
      setFeedbackBusy(false);
    }
  };

  if (matchState === 'loading') {
    return (
      <div className="animate-pulse space-y-8" aria-busy="true">
        <div className="h-2 w-40 bg-blush" />
        <div className="h-16 w-4/5 bg-blush" />
        <div className="h-3 w-1/3 bg-blush/60" />
        <div className="grid gap-10 border-t border-line/60 pt-8 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-3">
            <div className="h-3 w-full bg-blush/60" />
            <div className="h-3 w-5/6 bg-blush/60" />
            <div className="h-3 w-2/3 bg-blush/60" />
          </div>
          <div className="h-24 w-40 bg-blush" />
        </div>
      </div>
    );
  }

  if (matchState === 'error' || !match) {
    return (
      <div className="py-10">
        <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">The Match Story</p>
        <h1 className="mt-4 font-serif text-4xl leading-tight text-ink">This story cannot be opened.</h1>
        <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink/60">{matchError}</p>
        <Link
          to="/resume-matching"
          className="mt-8 inline-block border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
        >
          Return to Match Analysis
        </Link>
      </div>
    );
  }

  const explanationData = explanation.data;
  const gapsData = gaps.data;
  const planData = plan.data;
  const suggestionsData = suggestions.data;
  const applyUrl = job?.application_url ?? job?.listing_url ?? null;

  const matchedSkills = explanationData
    ? [...new Set([...explanationData.required_matched, ...explanationData.preferred_matched])]
    : match.matched_skills;

  const requiredGaps = gapsData?.items.filter((item) => item.requirement === 'required') ?? [];
  const preferredGaps = gapsData?.items.filter((item) => item.requirement === 'preferred') ?? [];
  const missingRequiredItems = requiredGaps.filter((item) => item.status !== 'matched');
  const missingPreferredItems = preferredGaps.filter((item) => item.status !== 'matched');

  return (
    <article>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/resume-matching"
          className="text-[11px] uppercase tracking-[0.14em] text-ink/50 transition-colors hover:text-ink"
        >
          ← Match Analysis
        </Link>
        <p className="text-[10px] uppercase tracking-[0.18em] text-ink/40">
          The Match Story · No. {String(match.id).padStart(3, '0')}
        </p>
      </div>

      {/* Masthead */}
      <header className="mt-8 grid gap-10 border-b border-line/60 pb-10 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">
            {joinMeta([
              job?.employment_type,
              job?.work_mode,
              job?.category,
              `stored ${formatDate(match.updated_at)}`,
            ])}
          </p>
          <h1 className="mt-4 max-w-3xl font-serif text-[clamp(2.5rem,6vw,4.6rem)] leading-[1.02] text-ink">
            {job?.title ?? `Job #${match.job_id}`}
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-ink/60">
            {joinMeta([
              job?.company,
              job?.location,
              job?.minimum_experience !== null && job?.minimum_experience !== undefined
                ? `${job.minimum_experience}+ years`
                : null,
              formatSalary(job ?? {}) || null,
            ])}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            {applyUrl && (
              <a
                href={applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-ink px-5 py-2.5 text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-ink/90"
              >
                Apply on source ↗
              </a>
            )}
            <Link
              to={`/resume-matching?job=${match.job_id}`}
              className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
            >
              Re-measure this role
            </Link>
            <Link
              to="/jobs"
              className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink/55 hover:border-ink hover:text-ink"
            >
              Back to the journal
            </Link>
          </div>
        </div>

        <aside className="border-t border-line/60 pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
          <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">The verdict</p>
          <div className="mt-4">
            <Score value={match.final_score} size="xl" />
            <ScoreBar value={match.final_score} className="mt-4" />
          </div>
          <p className="mt-4 text-sm leading-relaxed text-ink/65">
            {explanationData?.interpretation ??
              'The measured fit between your resume and this role.'}
          </p>

          <dl className="mt-6 space-y-2.5 text-xs">
            <div className="flex items-baseline justify-between gap-3 border-b border-line/40 pb-2">
              <dt className="text-ink/50">Required coverage</dt>
              <dd className="tabular-nums text-ink">{formatPercent(match.components?.required)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 border-b border-line/40 pb-2">
              <dt className="text-ink/50">Preferred coverage</dt>
              <dd className="tabular-nums text-ink">{formatPercent(match.components?.preferred)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-ink/50">Semantic similarity</dt>
              <dd className="tabular-nums text-ink">{formatPercent(match.components?.semantic)}</dd>
            </div>
          </dl>

          {explanationData?.confidence !== null && explanationData?.confidence !== undefined && (
            <p className="mt-4 text-[10px] uppercase tracking-[0.14em] text-ink/40">
              Confidence {Math.round(explanationData.confidence * 100)}%
            </p>
          )}
        </aside>
      </header>

      {/* Contents */}
      <nav
        aria-label="In this story"
        className="flex gap-6 overflow-x-auto border-b border-line/60 py-4 text-[10px] uppercase tracking-[0.14em] text-ink/45"
      >
        {[
          ['Why this role fits', 'fit'],
          ['Your strengths', 'strengths'],
          ['Where you are missing', 'gaps'],
          ['Improve your chances', 'improvements'],
          ['The role', 'role'],
        ].map(([label, anchor]) => (
          <a key={anchor} href={`#${anchor}`} className="whitespace-nowrap transition-colors hover:text-ink">
            {label}
          </a>
        ))}
      </nav>

      <div className="space-y-14 pt-12">
        {/* Why this role fits */}
        <section id="fit" className="scroll-mt-24">
          <SectionHead
            number="01"
            title="Why this role fits"
            note={
              explanationData
                ? explanationData.generated_by === 'ai'
                  ? 'AI-assisted wording'
                  : 'Deterministic reading'
                : undefined
            }
          />

          {explanation.loading && <DetailPlaceholder label="explanation" />}
          {explanation.error && (
            <DetailError message={explanation.error} onRetry={() => void loadExplanation(match.id)} />
          )}

          {explanationData && (
            <div className="mt-6 space-y-10">
              {match.rank_explanation && (
                <div className="border-l border-sage pl-4">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-sage">
                    Why this rank moved
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink/70">
                    {match.rank_explanation.summary}
                  </p>
                  <p className="mt-1 text-[11px] text-ink/40">
                    Engine score {formatPercent(match.rank_explanation.engine_score)} · adjustment{' '}
                    {match.rank_explanation.adjustment >= 0 ? '+' : ''}
                    {match.rank_explanation.adjustment.toFixed(1)} · blended{' '}
                    {formatPercent(match.rank_explanation.blended_score)}
                  </p>
                </div>
              )}

              <div className="grid gap-8 lg:grid-cols-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">Strongest reasons</p>
                  {explanationData.strengths.length > 0 ? (
                    <ul className="mt-3 space-y-2">
                      {explanationData.strengths.map((item) => (
                        <li key={item} className="border-b border-line/40 pb-2 text-sm leading-relaxed text-ink/70">
                          {item}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-ink/45">No strengths were recorded for this match.</p>
                  )}
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">Main gaps</p>
                  {explanationData.gaps.length > 0 ? (
                    <ul className="mt-3 space-y-2">
                      {explanationData.gaps.map((item) => (
                        <li key={item} className="border-b border-line/40 pb-2 text-sm leading-relaxed text-ink/70">
                          {item}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-ink/45">No gaps were recorded for this match.</p>
                  )}
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">Limitations</p>
                  {explanationData.limitations.length > 0 ? (
                    <ul className="mt-3 space-y-2">
                      {explanationData.limitations.map((item) => (
                        <li key={item} className="border-b border-line/40 pb-2 text-sm leading-relaxed text-ink/60">
                          {item}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-ink/45">No limitations were stated.</p>
                  )}
                </div>
              </div>

              {/* Score factors */}
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">What produced the score</p>
                <div className="mt-4 space-y-4">
                  {explanationData.score_factors.map((factor) => (
                    <div key={factor.component}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span className="text-ink/75">{factor.label}</span>
                        <span className="text-xs text-ink/45">
                          {factor.available
                            ? `${formatPercent(factor.score)} × weight ${Math.round((factor.weight ?? 0) * 100)}% = ${factor.contribution?.toFixed(1)} pts`
                            : `unavailable — ${factor.reason ?? 'no signal'}`}
                        </span>
                      </div>
                      <div className="mt-2 h-px w-full bg-line/50">
                        <div
                          className="h-px bg-ink"
                          style={{ width: `${factor.available ? Math.max(factor.score ?? 0, 1) : 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Experience / education / certifications */}
              <div className="grid gap-6 border-t border-line/50 pt-6 sm:grid-cols-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">Experience</p>
                  <p className="mt-2 text-sm leading-relaxed text-ink/65">{explanationData.experience.detail}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">Education</p>
                  <p className="mt-2 text-sm leading-relaxed text-ink/65">{explanationData.education.detail}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">Certifications</p>
                  <p className="mt-2 text-sm leading-relaxed text-ink/65">
                    {explanationData.certifications.detail}
                  </p>
                </div>
              </div>

              {explanationData.evidence.length > 0 && (
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">
                    Evidence ({explanationData.evidence.length})
                  </p>
                  <ul className="mt-3 divide-y divide-line/40">
                    {explanationData.evidence.map((item, index) => (
                      <li key={`${item.kind}-${item.label}-${index}`} className="grid gap-2 py-3 sm:grid-cols-[7rem_1fr]">
                        <span className="text-[10px] uppercase tracking-[0.12em] text-ink/40">
                          {item.status} · {item.kind.replace('_', ' ')}
                        </span>
                        <div>
                          <p className="text-sm text-ink/85">{item.label}</p>
                          <p className="text-xs leading-relaxed text-ink/55">{item.detail}</p>
                          <p className="mt-1 text-[10px] uppercase tracking-[0.1em] text-ink/30">
                            Source: {item.source}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Strengths */}
        <section id="strengths" className="scroll-mt-24">
          <SectionHead
            number="02"
            title="Your strengths"
            note={pluralize(matchedSkills.length, 'skill')}
          />
          <div className="mt-6">
            {matchedSkills.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {matchedSkills.map((skill) => (
                  <Tag key={skill} tone="matched">
                    {skill}
                  </Tag>
                ))}
              </div>
            ) : (
              <p className="text-sm leading-relaxed text-ink/50">
                No skills from this role were found in your resume. The gap analysis below shows
                what it asks for.
              </p>
            )}

            {match.discovered_skills.length > 0 && (
              <div className="mt-8 border-t border-line/50 pt-5">
                <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">
                  Skills discovered in your resume
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {match.discovered_skills.slice(0, 12).map((skill) => (
                    <Tag key={skill.skill} title={`Found as “${skill.phrase}”`}>
                      {skill.skill} · {Math.round(skill.confidence * 100)}%
                    </Tag>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Gaps */}
        <section id="gaps" className="scroll-mt-24">
          <SectionHead
            number="03"
            title="Where you are missing"
            note={
              gapsData
                ? `${missingRequiredItems.length} required · ${missingPreferredItems.length} preferred`
                : undefined
            }
          />

          {gaps.loading && <DetailPlaceholder label="skill gaps" />}
          {gaps.error && <DetailError message={gaps.error} onRetry={() => void loadGaps(match.id)} />}

          {gapsData && (
            <div className="mt-6 space-y-10">
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">Required</p>
                  <p className="text-[11px] text-ink/40">
                    {gapsData.required_matched}/{gapsData.required_total} matched
                  </p>
                </div>
                <GapItems items={requiredGaps} />
              </div>

              {preferredGaps.length > 0 && (
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">
                      Preferred (optional)
                    </p>
                    <p className="text-[11px] text-ink/40">
                      {gapsData.preferred_matched}/{gapsData.preferred_total} matched
                    </p>
                  </div>
                  <GapItems items={preferredGaps} />
                </div>
              )}

              {gapsData.unknowns.length > 0 && (
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">
                    Unknown — not counted as a failure
                  </p>
                  <ul className="mt-3 space-y-3">
                    {gapsData.unknowns.map((item) => (
                      <li key={item.area} className="border-l border-dashed border-line pl-4">
                        <p className="text-[10px] uppercase tracking-[0.12em] text-ink/40">{item.area}</p>
                        <p className="mt-1 text-sm leading-relaxed text-ink/60">{item.explanation}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {gapsData.related_not_counted.length > 0 && (
                <p className="text-xs leading-relaxed text-ink/45">
                  Related but not counted: {gapsData.related_not_counted.map((item) => `${item.requirement} (you have ${item.resume_has.join(', ')})`).join('; ')}.
                </p>
              )}

              {gapsData.notes.map((note) => (
                <p key={note} className="text-xs leading-relaxed text-ink/40">
                  — {note}
                </p>
              ))}
            </div>
          )}
        </section>

        {/* Improvements */}
        <section id="improvements" className="scroll-mt-24">
          <SectionHead number="04" title="Improve your chances" note="From the matching engine" />

          <div className="mt-6 grid gap-12 lg:grid-cols-2">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/50 pb-3">
                <h3 className="font-serif text-2xl leading-tight text-ink">A learning plan</h3>
                {planData && (
                  <span className="text-[10px] uppercase tracking-[0.12em] text-ink/35">
                    {planData.generated_by === 'ai' ? 'AI-assisted' : 'Deterministic'}
                  </span>
                )}
              </div>

              {plan.loading && <DetailPlaceholder label="improvement plan" />}
              {plan.error && <DetailError message={plan.error} onRetry={() => void loadPlan(match.id)} />}

              {planData && (
                <div className="mt-5 space-y-7">
                  {planData.focus_skills.length > 0 ? (
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.14em] text-ink/45">Focus skills</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {planData.focus_skills.map((skill) => (
                          <Tag key={skill} tone="missing">
                            {skill}
                          </Tag>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-ink/50">
                      No required-skill gaps to close for this role.
                    </p>
                  )}

                  {ACTIVITY_SECTIONS.map((section) => {
                    const activities = planData[section.key];
                    if (activities.length === 0) return null;
                    return (
                      <div key={section.key}>
                        <p className="text-[10px] uppercase tracking-[0.14em] text-ink/45">
                          {section.label}
                        </p>
                        <div className="mt-3">
                          <ActivityList activities={activities} />
                        </div>
                      </div>
                    );
                  })}

                  <div className="space-y-2 border-t border-line/50 pt-4 text-xs leading-relaxed text-ink/55">
                    <p>{planData.sequencing}</p>
                    <p>{planData.prioritisation}</p>
                  </div>

                  {planData.disclaimers.length > 0 && (
                    <ul className="space-y-1 border-l border-line pl-4 text-[11px] leading-relaxed text-ink/40">
                      {planData.disclaimers.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/50 pb-3">
                <h3 className="font-serif text-2xl leading-tight text-ink">Your resume, this role</h3>
                {suggestionsData && (
                  <span className="text-[10px] uppercase tracking-[0.12em] text-ink/35">
                    {suggestionsData.generated_by === 'ai' ? 'AI-assisted' : 'Deterministic'}
                  </span>
                )}
              </div>

              {suggestions.loading && <DetailPlaceholder label="resume suggestions" />}
              {suggestions.error && (
                <DetailError
                  message={suggestions.error}
                  onRetry={() => void loadSuggestions(match.id)}
                />
              )}

              {suggestionsData && (
                <div className="mt-5 space-y-7">
                  {suggestionsData.suggestions.length > 0 ? (
                    <ul className="space-y-5">
                      {suggestionsData.suggestions.map((item, index) => (
                        <SuggestionItem key={`${item.category}-${index}`} suggestion={item} />
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-ink/50">No resume suggestions for this match.</p>
                  )}

                  <div className="grid gap-5 border-t border-line/50 pt-4 sm:grid-cols-2">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.14em] text-ink/45">
                        Keywords present ({suggestionsData.keywords_present.length})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {suggestionsData.keywords_present.length > 0 ? (
                          suggestionsData.keywords_present.map((keyword) => (
                            <Tag key={keyword} tone="matched">
                              {keyword}
                            </Tag>
                          ))
                        ) : (
                          <span className="text-xs text-ink/45">None detected</span>
                        )}
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.14em] text-ink/45">
                        Relevant keywords absent ({suggestionsData.keywords_absent.length})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {suggestionsData.keywords_absent.length > 0 ? (
                          suggestionsData.keywords_absent.map((keyword) => (
                            <Tag key={keyword} tone="missing" title="Only include if this is true for you">
                              {keyword}
                            </Tag>
                          ))
                        ) : (
                          <span className="text-xs text-ink/45">The job’s keywords are covered</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] leading-relaxed text-ink/40">
                    Nothing is written to your resume automatically. Add a keyword only if it is
                    truthful.
                  </p>

                  {suggestionsData.disclaimers.length > 0 && (
                    <ul className="space-y-1 border-l border-line pl-4 text-[11px] leading-relaxed text-ink/40">
                      {suggestionsData.disclaimers.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* The role */}
        <section id="role" className="scroll-mt-24">
          <SectionHead number="05" title="The role" note={job?.source ?? undefined} />
          <div className="mt-6 grid gap-10 lg:grid-cols-[1.6fr_1fr]">
            <div>
              <p className="whitespace-pre-wrap text-[15px] leading-[1.85] text-ink/75">
                {job?.description ?? 'No description was stored for this listing.'}
              </p>

              {job && job.required_skills.length > 0 && (
                <div className="mt-8">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">Required skills</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {job.required_skills.map((skill) => (
                      <Tag key={skill} tone="default">
                        {skill}
                      </Tag>
                    ))}
                  </div>
                </div>
              )}

              {job && job.preferred_skills.length > 0 && (
                <div className="mt-5">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">Preferred skills</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {job.preferred_skills.map((skill) => (
                      <Tag key={skill} tone="preferred">
                        {skill}
                      </Tag>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <aside className="border-t border-line/60 pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
              <dl className="space-y-3 text-sm">
                <div className="flex items-baseline justify-between gap-4 border-b border-line/40 pb-2">
                  <dt className="text-ink/50">Company</dt>
                  <dd className="text-right text-ink">{job?.company ?? '—'}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-line/40 pb-2">
                  <dt className="text-ink/50">Location</dt>
                  <dd className="text-right text-ink">{job?.location ?? 'Not stated'}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-line/40 pb-2">
                  <dt className="text-ink/50">Employment</dt>
                  <dd className="text-right text-ink">{job?.employment_type ?? 'Not stated'}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-line/40 pb-2">
                  <dt className="text-ink/50">Work mode</dt>
                  <dd className="text-right text-ink">{job?.work_mode ?? 'Not stated'}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-line/40 pb-2">
                  <dt className="text-ink/50">Salary</dt>
                  <dd className="text-right text-ink">{formatSalary(job ?? {}) || 'Not stated'}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink/50">Minimum experience</dt>
                  <dd className="text-right text-ink">
                    {job?.minimum_experience !== null && job?.minimum_experience !== undefined
                      ? `${job.minimum_experience} years`
                      : 'Not stated'}
                  </dd>
                </div>
              </dl>

              {applyUrl && (
                <a
                  href={applyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-6 inline-block bg-ink px-5 py-2.5 text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-ink/90"
                >
                  Apply on source ↗
                </a>
              )}

              {job?.posted_date && (
                <p className="mt-4 text-[10px] uppercase tracking-[0.12em] text-ink/35">
                  Posted {formatDate(job.posted_date)}
                </p>
              )}
            </aside>
          </div>
        </section>

        {/* Feedback */}
        <section aria-label="Feedback" className="border-t border-line/60 pt-6">
          <p className="text-[10px] uppercase tracking-[0.18em] text-ink/45">Close the story</p>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink/60">
            Your verdict tunes the order of close matches when feedback-adjusted ranking is on. It
            never alters the stored score.
          </p>
          <div className="mt-4">
            <FeedbackPanel
              match={match}
              busy={feedbackBusy}
              error={feedbackError}
              onSubmit={submitFeedback}
            />
          </div>
        </section>
      </div>
    </article>
  );
}
