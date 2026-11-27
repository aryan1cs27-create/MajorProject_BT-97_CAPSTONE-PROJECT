import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import Alert from '../components/Alert';
import PageHeader from '../components/PageHeader';
import Score, { ScoreBar } from '../components/Score';
import Tag from '../components/Tag';
import { ApiError, api } from '../services/api';
import { formatLongDate, formatPercent, joinMeta, pluralize } from '../lib/format';
import type {
  Job,
  MatchExplanation,
  MatchResult,
  ResumeSummary,
  SemanticInfo,
} from '../types';

type LoadState = 'loading' | 'ready' | 'error';

interface Edition {
  resume: ResumeSummary | null;
  jobsTotal: number;
  matches: MatchResult[];
  matchesTotal: number;
  semantic: SemanticInfo | null;
}

const COLLECTION_SIZE = 6;

function jobOf(match: MatchResult): Job | null {
  return match.job ?? null;
}


export default function Dashboard() {
  const [edition, setEdition] = useState<Edition | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<MatchExplanation | null>(null);
  const [explanationFailed, setExplanationFailed] = useState(false);

  const load = useCallback(async () => {
    setState('loading');
    setError(null);
    try {
      const [resumePage, jobPage] = await Promise.all([
        api.listResumes(1, 1),
        api.listJobs({ page: 1, page_size: 1 }),
      ]);
      const resume = resumePage.items[0] ?? null;
      let matches: MatchResult[] = [];
      let matchesTotal = 0;
      let semantic: SemanticInfo | null = null;

      if (resume) {
        try {
          const response = await api.getMatchesForResume(resume.id, 1, COLLECTION_SIZE, 'engine');
          matches = response.items;
          matchesTotal = response.total;
          semantic = response.semantic;
        } catch (matchError) {
          // A resume without stored matches is a normal, empty edition.
          if (!(matchError instanceof ApiError && matchError.status === 404)) throw matchError;
        }
      }

      setEdition({ resume, jobsTotal: jobPage.total, matches, matchesTotal, semantic });
      setState('ready');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not compose this edition.');
      setState('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const featured = edition?.matches.find((match) => jobOf(match)) ?? null;
  const featuredJob = featured ? jobOf(featured) : null;
  const rest = edition ? edition.matches.filter((match) => match.id !== featured?.id) : [];

  useEffect(() => {
    setExplanation(null);
    setExplanationFailed(false);
    if (!featured) return;

    let cancelled = false;
    api
      .getMatchExplanation(featured.id)
      .then((data) => {
        if (!cancelled) setExplanation(data);
      })
      .catch(() => {
        if (!cancelled) setExplanationFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [featured]);

  const dateLabel = formatLongDate();

  return (
    <div>
      <PageHeader
        kicker={`The Edition · ${dateLabel}`}
        title="A better match for what comes next."
        standfirst="Your resume has been read closely. Every opportunity in this edition is measured against it — the skills you have, the experience you carry and the language you use. What follows is not a list of everything. It is the part that fits."
        meta={
          <dl className="grid gap-6 border-t border-line/60 pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-[10px] uppercase tracking-[0.18em] text-ink/45">Reader</dt>
              <dd className="mt-1 leading-snug text-ink">
                {edition?.resume
                  ? (edition.resume.candidate_name ?? edition.resume.original_filename)
                  : 'No profile yet'}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.18em] text-ink/45">Your matches</dt>
              <dd className="mt-1 leading-snug text-ink">
                {state === 'loading'
                  ? 'Composing…'
                  : edition && edition.resume
                    ? edition.matchesTotal > 0
                      ? pluralize(edition.matchesTotal, 'role') + ' measured'
                      : 'Not yet analysed'
                    : 'Awaiting a resume'}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.18em] text-ink/45">In the journal</dt>
              <dd className="mt-1 leading-snug text-ink">
                {edition ? pluralize(edition.jobsTotal, 'opportunity', 'opportunities') : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.18em] text-ink/45">Reading of your text</dt>
              <dd className="mt-1 leading-snug text-ink">
                {edition?.semantic
                  ? edition.semantic.available
                    ? 'Skills + semantic'
                    : 'Skills only'
                  : '—'}
              </dd>
            </div>
          </dl>
        }
      />

      <div className="mt-10 space-y-12">
        {state === 'loading' && <EditionSkeleton />}

        {state === 'error' && (
          <Alert kind="error">
            {error}{' '}
            <button type="button" onClick={() => void load()} className="underline underline-offset-4">
              Try again
            </button>
          </Alert>
        )}

        {state === 'ready' && edition && !edition.resume && (
          <section className="grid gap-10 border-b border-line/60 pb-12 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">To begin</p>
              <h2 className="mt-3 font-serif text-4xl leading-tight text-ink sm:text-5xl">
                Your edition begins with a resume.
              </h2>
              <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-ink/65">
                Upload a PDF or DOCX and MatchWise will extract your skills, read the language of
                your experience and score every role in the journal against it.
              </p>
              <Link
                to="/resumes"
                className="mt-7 inline-flex items-center gap-3 bg-ink px-6 py-3 text-[11px] uppercase tracking-[0.18em] text-white transition-colors hover:bg-ink/90"
              >
                Add your resume <span aria-hidden="true">→</span>
              </Link>
            </div>
            <aside className="border-t border-line/60 pt-6 text-sm leading-relaxed text-ink/55 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
              <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">Already waiting</p>
              <p className="mt-3 font-serif text-3xl leading-snug text-ink">
                {pluralize(edition.jobsTotal, 'role')}
              </p>
              <p className="mt-2">in the journal, ready to be measured against your profile.</p>
              <Link
                to="/jobs"
                className="mt-5 inline-block border-b border-line pb-0.5 text-xs uppercase tracking-[0.14em] text-ink hover:border-ink"
              >
                Browse the journal
              </Link>
            </aside>
          </section>
        )}

        {state === 'ready' && edition && edition.resume && edition.matchesTotal === 0 && (
          <section className="border-b border-line/60 pb-12">
            <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">Edition in waiting</p>
            <h2 className="mt-3 max-w-2xl font-serif text-4xl leading-tight text-ink sm:text-5xl">
              Your resume is on file. Your edition is not yet composed.
            </h2>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-ink/65">
              Matching has not been run for{' '}
              <span className="text-ink">
                {edition.resume.candidate_name ?? edition.resume.original_filename}
              </span>
              . Once scored, the strongest fit leads this page and the rest follow beneath it.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-5">
              <Link
                to="/resume-matching"
                className="inline-flex items-center gap-3 bg-ink px-6 py-3 text-[11px] uppercase tracking-[0.18em] text-white transition-colors hover:bg-ink/90"
              >
                Compose my edition <span aria-hidden="true">→</span>
              </Link>
              <span className="text-xs text-ink/45">
                {pluralize(edition.jobsTotal, 'role')} in the journal
              </span>
            </div>
          </section>
        )}

        {state === 'ready' && featured && featuredJob && (
          <article className="rise grid gap-10 border-b border-line/60 pb-12 lg:grid-cols-[1.55fr_1fr]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">
                  Featured opportunity · No. 01
                </p>
                {featuredJob.employment_type && <Tag tone="preferred">{featuredJob.employment_type}</Tag>}
              </div>

              <Link to={`/match/${featured.id}`} className="group mt-4 block">
                <h2 className="max-w-2xl font-serif text-[clamp(2.2rem,5vw,3.8rem)] leading-[1.03] text-ink">
                  {featuredJob.title}
                  <span
                    aria-hidden="true"
                    className="ml-3 inline-block align-middle text-[0.45em] text-ink/30 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-ink"
                  >
                    →
                  </span>
                </h2>
              </Link>

              <p className="mt-3 text-sm text-ink/60">
                {joinMeta([
                  featuredJob.company,
                  featuredJob.location,
                  featuredJob.work_mode,
                  featuredJob.category,
                ])}
              </p>

              <p className="mt-6 max-w-2xl text-[15px] leading-[1.75] text-ink/75">
                {explanation?.interpretation ??
                  (explanationFailed || !featured
                    ? `This role matches ${featured.matched_skills.length} of your skills in the resume${
                        featured.missing_required.length > 0
                          ? `, with ${pluralize(featured.missing_required.length, 'required skill')} still to learn`
                          : ', with every required skill covered'
                      }.`
                    : 'Reading the evidence behind this match…')}
              </p>

              {featured.matched_skills.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-1.5">
                  {featured.matched_skills.slice(0, 8).map((skill) => (
                    <Tag key={skill} tone="matched">
                      {skill}
                    </Tag>
                  ))}
                  {featured.matched_skills.length > 8 && (
                    <Tag tone="muted">+{featured.matched_skills.length - 8} more</Tag>
                  )}
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link
                  to={`/match/${featured.id}`}
                  className="inline-flex items-center gap-3 bg-ink px-5 py-2.5 text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-ink/90"
                >
                  Read the match story <span aria-hidden="true">→</span>
                </Link>
                {featuredJob.application_url && (
                  <a
                    href={featuredJob.application_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
                  >
                    Apply on source ↗
                  </a>
                )}
              </div>
            </div>

            <aside className="border-t border-line/60 pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
              <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">The verdict</p>
              <div className="mt-5">
                <Score value={featured.final_score} size="xl" />
                <ScoreBar value={featured.final_score} className="mt-4" />
                <p className="mt-3 text-xs leading-relaxed text-ink/55">
                  {explanation && explanation.confidence !== null
                    ? `Confidence in this reading: ${Math.round(explanation.confidence * 100)}%.`
                    : 'A weighted reading of required skills, preferred skills and language.'}
                </p>
              </div>

              <dl className="mt-7 space-y-3 text-sm">
                <div className="flex items-baseline justify-between gap-4 border-b border-line/40 pb-2">
                  <dt className="text-ink/55">Required skills</dt>
                  <dd className="tabular-nums text-ink">{formatPercent(featured.components?.required)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-line/40 pb-2">
                  <dt className="text-ink/55">Preferred skills</dt>
                  <dd className="tabular-nums text-ink">
                    {formatPercent(featured.components?.preferred)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-ink/55">Semantic similarity</dt>
                  <dd className="tabular-nums text-ink">
                    {formatPercent(featured.components?.semantic)}
                  </dd>
                </div>
              </dl>

              {featured.missing_required.length > 0 && (
                <div className="mt-6">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-ink/45">
                    Where it asks more
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {featured.missing_required.slice(0, 6).map((skill) => (
                      <Tag key={skill} tone="missing" title="Required skill not found in the resume">
                        {skill}
                      </Tag>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </article>
        )}

        {state === 'ready' && rest.length > 0 && (
          <section aria-labelledby="also-in-edition">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="also-in-edition" className="font-serif text-3xl leading-tight text-ink">
                Also in this edition
              </h2>
              <p className="text-[10px] uppercase tracking-[0.16em] text-ink/45">
                Selected for your profile
              </p>
            </div>

            <ul className="mt-6 border-t border-line/60">
              {rest.map((match, index) => {
                const job = jobOf(match);
                if (!job) return null;
                return (
                  <li key={match.id} className="border-b border-line/60">
                    <Link
                      to={`/match/${match.id}`}
                      className="group grid gap-4 py-7 sm:grid-cols-[auto_1fr_auto] sm:items-start sm:gap-6"
                    >
                      <span className="pt-1 text-[10px] uppercase tracking-[0.18em] text-ink/35 sm:w-8">
                        {String(index + 2).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-serif text-2xl leading-snug text-ink transition-transform duration-200 group-hover:translate-x-0.5 sm:text-3xl">
                          {job.title}
                        </h3>
                        <p className="mt-1 text-xs text-ink/55">
                          {joinMeta([
                            job.company,
                            job.location,
                            job.employment_type,
                            job.work_mode,
                          ])}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {match.matched_skills.slice(0, 4).map((skill) => (
                            <Tag key={skill} tone="muted">
                              {skill}
                            </Tag>
                          ))}
                          {match.missing_required.length > 0 && (
                            <Tag tone="missing">
                              {pluralize(match.missing_required.length, 'gap')}
                            </Tag>
                          )}
                        </div>
                      </div>
                      <div className="flex items-baseline gap-4 sm:flex-col sm:items-end sm:gap-2">
                        <Score value={match.final_score} size="md" />
                        <ScoreBar value={match.final_score} className="w-24 sm:w-28" />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {state === 'ready' && edition && (
          <section className="grid gap-8 border-b border-line/60 pb-12 lg:grid-cols-[1.2fr_1fr] lg:items-end">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">Continue reading</p>
              <Link to="/jobs" className="group mt-3 block">
                <h2 className="font-serif text-4xl leading-tight text-ink sm:text-5xl">
                  The full job journal
                  <span
                    aria-hidden="true"
                    className="ml-3 inline-block align-middle text-[0.4em] text-ink/30 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-ink"
                  >
                    →
                  </span>
                </h2>
              </Link>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink/60">
                {pluralize(edition.jobsTotal, 'opportunity', 'opportunities')} in the journal, with
                search, filters and the match score beside each title where a score exists.
              </p>
            </div>
            <div className="flex flex-wrap gap-x-8 gap-y-3 text-xs uppercase tracking-[0.14em] lg:justify-end">
              <Link to="/jobs" className="border-b border-line pb-0.5 text-ink hover:border-ink">
                Browse every role
              </Link>
              <Link
                to="/resume-matching"
                className="border-b border-line pb-0.5 text-ink hover:border-ink"
              >
                Review the analysis
              </Link>
            </div>
          </section>
        )}

        {state === 'ready' && (
          <section aria-label="How this edition is made" className="grid gap-8 sm:grid-cols-3">
            {[
              {
                number: '01',
                title: 'Your profile is read',
                detail:
                  'The resume is parsed for skills and experience signals. Nothing is added that you did not put there.',
              },
              {
                number: '02',
                title: 'Every role is scored',
                detail:
                  'Required skills, preferred skills and semantic similarity are weighted into a single match score.',
              },
              {
                number: '03',
                title: 'The evidence is kept',
                detail:
                  'Each match can be opened as a story: strengths, gaps, suggestions and the exact factors behind the score.',
              },
            ].map((note) => (
              <div key={note.number} className="border-t border-line/60 pt-4">
                <p className="text-[10px] uppercase tracking-[0.18em] text-ink/35">{note.number}</p>
                <h3 className="mt-2 font-serif text-xl leading-snug text-ink">{note.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-ink/55">{note.detail}</p>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

function EditionSkeleton() {
  return (
    <div aria-busy="true" className="animate-pulse space-y-10">
      <div className="grid gap-10 lg:grid-cols-[1.55fr_1fr]">
        <div className="space-y-4">
          <div className="h-2 w-32 bg-blush" />
          <div className="h-12 w-4/5 bg-blush" />
          <div className="h-12 w-3/5 bg-blush" />
          <div className="h-3 w-1/3 bg-blush/70" />
          <div className="h-3 w-full bg-blush/60" />
          <div className="h-3 w-2/3 bg-blush/60" />
        </div>
        <div className="space-y-4 border-line/60 lg:border-l lg:pl-10">
          <div className="h-2 w-24 bg-blush" />
          <div className="h-20 w-40 bg-blush" />
          <div className="h-px w-full bg-line" />
          <div className="h-2 w-full bg-blush/70" />
        </div>
      </div>
      <div className="space-y-4 border-t border-line/60 pt-8">
        <div className="h-2 w-40 bg-blush" />
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex items-center justify-between gap-6 border-b border-line/40 py-5">
            <div className="w-2/3 space-y-2">
              <div className="h-7 w-2/3 bg-blush" />
              <div className="h-2 w-1/3 bg-blush/60" />
            </div>
            <div className="h-8 w-20 bg-blush" />
          </div>
        ))}
      </div>
    </div>
  );
}
