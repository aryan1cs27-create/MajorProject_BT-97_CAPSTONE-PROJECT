import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import FeedbackPanel from '../components/FeedbackPanel';
import PageHeader from '../components/PageHeader';
import Score, { ScoreBar } from '../components/Score';
import Tag from '../components/Tag';
import { ApiError, api } from '../services/api';
import { joinMeta, pluralize } from '../lib/format';
import type {
  FeedbackInput,
  FeedbackOutcome,
  Job,
  MatchResult,
  RankMode,
  ResumeSummary,
  SemanticInfo,
} from '../types';

const OUTCOME_LABELS: Record<FeedbackOutcome, string> = {
  shortlisted: 'Shortlisted',
  applied: 'Applied',
  interview: 'Interview',
  rejected: 'Rejected',
};

const fieldClass =
  'mt-1 w-full border-0 border-b border-line bg-transparent px-0 py-2 text-sm text-ink focus:border-ink focus:outline-none disabled:opacity-50';

export default function ResumeMatching() {
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<number | null>(null);
  const [results, setResults] = useState<MatchResult[]>([]);
  const [semantic, setSemantic] = useState<SemanticInfo | null>(null);
  const [feedbackCoverage, setFeedbackCoverage] = useState(0);

  const [rankMode, setRankMode] = useState<RankMode>('engine');
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackOutcome>('all');
  const [feedbackBusy, setFeedbackBusy] = useState<Record<number, boolean>>({});
  const [feedbackErrors, setFeedbackErrors] = useState<Record<number, string | null>>({});

  // Deep link from the journal / live desk: /resume-matching?job=<id>
  const [searchParams, setSearchParams] = useSearchParams();
  const focusJobId = Number(searchParams.get('job')) || null;
  const [focusJob, setFocusJob] = useState<Job | null>(null);

  const [loadingResumes, setLoadingResumes] = useState(true);
  const [loadingResults, setLoadingResults] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadResumes = useCallback(async () => {
    setLoadingResumes(true);
    try {
      const page = await api.listResumes(1, 100);
      setResumes(page.items);
      if (page.items.length > 0) {
        setSelectedResumeId((current) => current ?? page.items[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load your profiles.');
    } finally {
      setLoadingResumes(false);
    }
  }, []);

  const loadStoredResults = useCallback(
    async (resumeId: number) => {
      setLoadingResults(true);
      setError(null);
      try {
        const response = await api.getMatchesForResume(resumeId, 1, 50, rankMode);
        const items =
          focusJobId === null
            ? response.items
            : response.items.filter((item) => item.job_id === focusJobId);
        setResults(items);
        setSemantic(response.semantic);
        setFeedbackCoverage(response.feedback_coverage);
      } catch (err) {
        setResults([]);
        if (err instanceof ApiError && err.status === 404) {
          setSemantic(null);
          setFeedbackCoverage(0);
        } else {
          setError(err instanceof ApiError ? err.message : 'Could not load the analysis.');
        }
      } finally {
        setLoadingResults(false);
      }
    },
    [focusJobId, rankMode],
  );

  useEffect(() => {
    void loadResumes();
  }, [loadResumes]);

  useEffect(() => {
    if (focusJobId === null) {
      setFocusJob(null);
      return;
    }
    let cancelled = false;
    api
      .getJob(focusJobId)
      .then((job) => {
        if (!cancelled) setFocusJob(job);
      })
      .catch(() => {
        if (!cancelled) setFocusJob(null);
      });
    return () => {
      cancelled = true;
    };
  }, [focusJobId]);

  useEffect(() => {
    if (selectedResumeId !== null) {
      void loadStoredResults(selectedResumeId);
    }
  }, [selectedResumeId, loadStoredResults]);

  const onCalculate = async () => {
    if (selectedResumeId === null) return;
    setCalculating(true);
    setError(null);
    try {
      const response = await api.calculateMatches(
        selectedResumeId,
        focusJobId === null ? undefined : [focusJobId],
      );
      const items =
        focusJobId === null
          ? response.items
          : response.items.filter((item) => item.job_id === focusJobId);
      setResults(items);
      setSemantic(response.semantic);
      setFeedbackCoverage(0);
      if (rankMode === 'blended') {
        await loadStoredResults(selectedResumeId);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not run the analysis.');
    } finally {
      setCalculating(false);
    }
  };

  const submitFeedback = async (match: MatchResult, payload: FeedbackInput) => {
    setFeedbackBusy((prev) => ({ ...prev, [match.id]: true }));
    setFeedbackErrors((prev) => ({ ...prev, [match.id]: null }));
    try {
      const event = await api.submitFeedback(match.id, payload);
      setResults((prev) =>
        prev.map((item) => (item.id === match.id ? { ...item, latest_feedback: event } : item)),
      );
      if (rankMode === 'blended' && selectedResumeId !== null) {
        await loadStoredResults(selectedResumeId);
      }
    } catch (err) {
      setFeedbackErrors((prev) => ({
        ...prev,
        [match.id]: err instanceof ApiError ? err.message : 'Could not save feedback.',
      }));
    } finally {
      setFeedbackBusy((prev) => ({ ...prev, [match.id]: false }));
    }
  };

  const selectedResume = resumes.find((resume) => resume.id === selectedResumeId) ?? null;
  const visibleResults =
    statusFilter === 'all'
      ? results
      : results.filter((match) => match.latest_feedback?.outcome === statusFilter);

  return (
    <div>
      <PageHeader
        kicker="Match Analysis"
        title="How your story meets the work."
        standfirst="Every stored match is a measured reading: required skills, preferred skills and the semantic distance between your resume and the role. Open any match to read the full story behind its score."
        meta={
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-4 text-[11px] uppercase tracking-[0.14em] text-ink/45">
            <span>
              {results.length > 0 ? `${results.length} matches in this reading` : 'No reading yet'}
            </span>
            <span>
              {semantic
                ? semantic.available
                  ? 'Skills + semantic matching'
                  : 'Skills-only matching'
                : 'Semantic status unknown'}
            </span>
          </div>
        }
      />

      <div className="mt-8 space-y-10">
        {error && <Alert kind="error">{error}</Alert>}

        {semantic && !semantic.available && (
          <Alert kind="note">
            <strong className="font-medium">Semantic matching is unavailable.</strong>{' '}
            {semantic.reason ?? 'The model could not be loaded.'} Scores use skill coverage only,
            with the weights redistributed automatically.
          </Alert>
        )}

        {/* Controls */}
        <section aria-label="Analysis controls" className="border-y border-line/60 py-5">
          <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label className="block max-w-md">
              <span className="text-[10px] uppercase tracking-[0.16em] text-ink/50">
                Reading the profile of
              </span>
              <select
                value={selectedResumeId ?? ''}
                onChange={(event) => setSelectedResumeId(Number(event.target.value))}
                disabled={loadingResumes || resumes.length === 0}
                className={fieldClass}
              >
                {resumes.length === 0 && <option value="">No resume on file</option>}
                {resumes.map((resume) => (
                  <option key={resume.id} value={resume.id}>
                    {resume.candidate_name ?? 'Unnamed candidate'} — {resume.original_filename}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={() => void onCalculate()}
              disabled={calculating || selectedResumeId === null}
              className="bg-ink px-6 py-3 text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-ink/90 disabled:opacity-40"
            >
              {calculating
                ? 'Reading…'
                : focusJobId !== null
                  ? 'Measure this role'
                  : 'Run the analysis'}
            </button>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-line/40 pt-4">
            <div className="flex items-center gap-3">
              <span className="text-[10px] uppercase tracking-[0.16em] text-ink/45">Order</span>
              <div role="group" aria-label="Ranking mode" className="flex items-center gap-4">
                {(['engine', 'blended'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={rankMode === mode}
                    onClick={() => setRankMode(mode)}
                    className={`text-[11px] uppercase tracking-[0.12em] transition-colors ${
                      rankMode === mode
                        ? 'border-b border-ink pb-0.5 text-ink'
                        : 'text-ink/40 hover:text-ink'
                    }`}
                  >
                    {mode === 'engine' ? 'Engine score' : 'With feedback'}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] leading-relaxed text-ink/40">
              {rankMode === 'blended'
                ? 'Your feedback can reorder close matches; stored engine scores never change.'
                : 'Stored engine order. Feedback never rewrites the score.'}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] uppercase tracking-[0.12em] text-ink/40">
            <span>{pluralize(resumes.length, 'profile')} available</span>
            {feedbackCoverage > 0 && (
              <span>
                Feedback coverage {Math.round(feedbackCoverage * 100)}%
              </span>
            )}
            {selectedResume && <span>Reading {selectedResume.original_filename}</span>}
          </div>

          {focusJobId !== null && (
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-l border-line pl-4 text-xs leading-relaxed text-ink/60">
              <span>
                <span className="text-[10px] uppercase tracking-[0.16em] text-ink/45">Focused role</span>
                <span className="ml-2 text-ink">
                  {focusJob ? `${focusJob.title} · ${focusJob.company}` : `job #${focusJobId}`}
                </span>
              </span>
              <span className="text-ink/40">
                Measuring runs against this role only.
              </span>
              <button
                type="button"
                onClick={() => setSearchParams({})}
                className="ml-auto text-[11px] uppercase tracking-[0.12em] text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
              >
                Clear focus
              </button>
            </div>
          )}

          {calculating && (
            <div className="mt-4 animate-pulse" aria-hidden="true">
              <div className="h-px w-1/3 bg-ink" />
            </div>
          )}
        </section>

        {/* Results */}
        <section aria-label="Ranked matches">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line/60 pb-4">
            <h2 className="font-serif text-3xl leading-tight text-ink">The ranked index</h2>
            <div className="flex flex-wrap items-center gap-5">
              {results.length > 0 && (
                <label className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-ink/40">
                  Status
                  <select
                    value={statusFilter}
                    onChange={(event) =>
                      setStatusFilter(event.target.value as 'all' | FeedbackOutcome)
                    }
                    className="border-0 border-b border-line bg-transparent px-0 py-1 text-xs normal-case tracking-normal text-ink focus:border-ink focus:outline-none"
                  >
                    <option value="all">All</option>
                    {(Object.keys(OUTCOME_LABELS) as FeedbackOutcome[]).map((outcome) => (
                      <option key={outcome} value={outcome}>
                        {OUTCOME_LABELS[outcome]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {results.length > 0 && (
                <span className="text-[10px] uppercase tracking-[0.14em] text-ink/35">
                  {visibleResults.length === results.length
                    ? pluralize(results.length, 'role')
                    : `${visibleResults.length} of ${results.length} roles`}
                </span>
              )}
            </div>
          </div>

          {loadingResults ? (
            <div className="mt-2" aria-busy="true">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="animate-pulse space-y-3 border-b border-line/40 py-6">
                  <div className="h-7 w-1/2 bg-blush" />
                  <div className="h-2 w-1/3 bg-blush/60" />
                  <div className="h-2 w-2/3 bg-blush/50" />
                </div>
              ))}
            </div>
          ) : resumes.length === 0 ? (
            <EmptyState
              title="There is no profile to read"
              description="Upload a PDF or DOCX in your Career Profile first. Matching runs on the extracted text stored in MySQL."
              action={
                <Link
                  to="/resumes"
                  className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
                >
                  Add your resume →
                </Link>
              }
            />
          ) : results.length === 0 ? (
            <EmptyState
              title="No analysis covers this role yet"
              description={
                focusJobId !== null
                  ? 'This role has not been measured against the selected profile. Use “Measure this role” above to score it, or clear the focus to see the stored index.'
                  : 'Run the analysis to score every role in the journal against this profile. The strongest fits will lead the index.'
              }
              action={
                <button
                  type="button"
                  onClick={() => void onCalculate()}
                  disabled={calculating}
                  className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink disabled:opacity-40"
                >
                  {calculating ? 'Measuring…' : 'Run the analysis'}
                </button>
              }
            />
          ) : visibleResults.length === 0 ? (
            <EmptyState
              title="No matches carry that outcome"
              description="Feedback outcomes are attached per match. Return to all matches to see the full reading."
              action={
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
                >
                  Show all matches
                </button>
              }
            />
          ) : (
            <ul>
              {visibleResults.map((match, index) => {
                const job = match.job;
                return (
                  <li key={match.id} className="border-b border-line/60">
                    <div className="grid gap-5 py-7 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-6">
                      <span className="hidden pt-1 text-[10px] uppercase tracking-[0.18em] text-ink/30 sm:block">
                        {String(index + 1).padStart(2, '0')}
                      </span>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                          {job ? (
                            <Link to={`/match/${match.id}`} className="group">
                              <h3 className="font-serif text-2xl leading-snug text-ink transition-colors group-hover:text-ink/80 sm:text-3xl">
                                {job.title}
                              </h3>
                            </Link>
                          ) : (
                            <h3 className="font-serif text-2xl leading-snug text-ink">
                              Job #{match.job_id}
                            </h3>
                          )}
                          {job?.employment_type && <Tag tone="preferred">{job.employment_type}</Tag>}
                          {match.signals.seniority && <Tag>{match.signals.seniority}</Tag>}
                        </div>

                        <p className="mt-1.5 text-xs leading-relaxed text-ink/55">
                          {joinMeta([
                            job?.company,
                            job?.location,
                            job?.work_mode,
                            match.signals.role_family,
                          ])}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {match.matched_skills.slice(0, 6).map((skill) => (
                            <Tag key={skill} tone="matched">
                              {skill}
                            </Tag>
                          ))}
                          {match.missing_required.slice(0, 4).map((skill) => (
                            <Tag key={`missing-${skill}`} tone="missing" title="Required skill not in the resume">
                              {skill}
                            </Tag>
                          ))}
                          {match.missing_required.length > 4 && (
                            <Tag tone="muted">+{match.missing_required.length - 4} gaps</Tag>
                          )}
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] uppercase tracking-[0.12em]">
                          <Link
                            to={`/match/${match.id}`}
                            className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
                          >
                            Read the match story →
                          </Link>
                          {match.rank_explanation && (
                            <span className="normal-case tracking-normal text-ink/40">
                              {match.rank_explanation.summary}
                            </span>
                          )}
                        </div>

                        <div className="mt-2">
                          <FeedbackPanel
                            match={match}
                            busy={Boolean(feedbackBusy[match.id])}
                            error={feedbackErrors[match.id] ?? null}
                            onSubmit={(payload) => submitFeedback(match, payload)}
                          />
                        </div>
                      </div>

                      <div className="flex items-start justify-between gap-4 sm:flex-col sm:items-end">
                        <Score value={match.final_score} size="md" label="match" />
                        <ScoreBar value={match.final_score} className="w-28" />
                        <p className="text-right text-[10px] uppercase leading-relaxed tracking-[0.12em] text-ink/35">
                          {match.matched_skills.length} matched
                          <br />
                          {match.missing_required.length} required gap
                          {match.missing_required.length === 1 ? '' : 's'}
                        </p>
                        {match.latest_feedback?.verdict === 'helpful' && (
                          <span className="text-[10px] uppercase tracking-[0.12em] text-sage">
                            Marked helpful
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <p className="max-w-2xl text-xs leading-relaxed text-ink/40">
          Scores are stored, never rewritten by feedback. The analysis page shows the strongest
          reading available from the backend; if a detail has not been generated for a match, its
          story will say so rather than invent one.
        </p>
      </div>
    </div>
  );
}
