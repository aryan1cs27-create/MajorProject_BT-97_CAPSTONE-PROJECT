import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Tag from '../components/Tag';
import { ApiError, api } from '../services/api';
import { joinMeta, pluralize } from '../lib/format';
import type { MatchResult, ResumeDetail, ResumeSuggestions, ResumeSummary } from '../types';

interface Demand {
  skill: string;
  required: number;
  preferred: number;
  matched: number;
  missing: number;
  firstMissingMatchId: number | null;
}

const fieldClass =
  'mt-1 w-full border-0 border-b border-line bg-transparent px-0 py-2 text-sm text-ink focus:border-ink focus:outline-none disabled:opacity-50';

export default function Skills() {
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<number | null>(null);
  const [profile, setProfile] = useState<ResumeDetail | null>(null);
  const [matches, setMatches] = useState<MatchResult[]>([]);
  const [suggestions, setSuggestions] = useState<{
    data: ResumeSuggestions;
    jobTitle: string;
    matchId: number;
  } | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadResumes = useCallback(async () => {
    setLoading(true);
    try {
      const page = await api.listResumes(1, 100);
      setResumes(page.items);
      setSelectedResumeId((current) => current ?? page.items[0]?.id ?? null);
      if (page.items.length === 0) setLoading(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not load your profiles.');
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadResumes();
  }, [loadResumes]);

  useEffect(() => {
    if (selectedResumeId === null) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setSuggestions(null);

    api
      .getResume(selectedResumeId)
      .then((data) => {
        if (!cancelled) setProfile(data);
      })
      .catch(() => {
        if (!cancelled) setProfile(null);
      });

    api
      .getMatchesForResume(selectedResumeId, 1, 100, 'engine')
      .then((response) => {
        if (!cancelled) setMatches(response.items);
      })
      .catch((err) => {
        if (cancelled) return;
        setMatches([]);
        if (!(err instanceof ApiError && err.status === 404)) {
          setError(err instanceof ApiError ? err.message : 'Could not load the analysis.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedResumeId]);

  useEffect(() => {
    const first = matches.find((match) => match.job);
    if (!first || !first.job) {
      setSuggestions(null);
      return;
    }
    let cancelled = false;
    api
      .getResumeSuggestions(first.id)
      .then((data) => {
        if (!cancelled) {
          setSuggestions({ data, jobTitle: first.job?.title ?? 'your closest match', matchId: first.id });
        }
      })
      .catch(() => {
        if (!cancelled) setSuggestions(null);
      });
    return () => {
      cancelled = true;
    };
  }, [matches]);

  const analysis = useMemo(() => {
    const demand = new Map<string, Demand>();
    const matchedSkills = new Map<string, number>();

    const analysed = matches.filter((match) => match.job);

    const ensure = (skill: string): Demand => {
      let entry = demand.get(skill);
      if (!entry) {
        entry = {
          skill,
          required: 0,
          preferred: 0,
          matched: 0,
          missing: 0,
          firstMissingMatchId: null,
        };
        demand.set(skill, entry);
      }
      return entry;
    };

    for (const match of analysed) {
      const job = match.job;
      if (!job) continue;

      new Set(job.required_skills).forEach((skill) => {
        ensure(skill).required += 1;
      });
      new Set(job.preferred_skills).forEach((skill) => {
        ensure(skill).preferred += 1;
      });
      new Set(match.matched_skills).forEach((skill) => {
        ensure(skill).matched += 1;
        matchedSkills.set(skill, (matchedSkills.get(skill) ?? 0) + 1);
      });
      new Set(match.missing_required).forEach((skill) => {
        const entry = ensure(skill);
        entry.missing += 1;
        if (entry.firstMissingMatchId === null) entry.firstMissingMatchId = match.id;
      });
    }

    const ranked = [...demand.values()].sort(
      (a, b) =>
        b.required - a.required ||
        b.preferred - a.preferred ||
        b.missing - a.missing ||
        a.skill.localeCompare(b.skill),
    );

    return {
      compared: analysed.length,
      demand: ranked,
      matched: [...matchedSkills.entries()].sort((a, b) => b[1] - a[1]),
      requiredMissing: ranked.filter((entry) => entry.missing > 0).sort((a, b) => b.missing - a.missing),
      preferredMissing: ranked.filter((entry) => !entry.missing && entry.preferred > 0),
    };
  }, [matches]);

  const selectedResume = resumes.find((resume) => resume.id === selectedResumeId) ?? null;
  const topDemand = analysis.demand.slice(0, 14);

  return (
    <div>
      <PageHeader
        kicker="The Skills Perspective"
        title="What the work asks for, and what you already have."
        standfirst="This page reads across every role your resume has been measured against. It counts the skills those roles ask for and marks the ones your resume already covers — no market trends, no outside data, only your own matches."
        meta={
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-4 text-[11px] uppercase tracking-[0.14em] text-ink/45">
            <span>{loading ? 'Counting…' : `${analysis.compared} roles compared`}</span>
            <span>
              {analysis.demand.length} distinct skills asked for · {analysis.matched.length} recognised in
              your resume
            </span>
          </div>
        }
      />

      <div className="mt-8 space-y-10">
        {error && <Alert kind="error">{error}</Alert>}

        {resumes.length > 1 && (
          <label className="block max-w-md border-b border-line/60 pb-4">
            <span className="text-[10px] uppercase tracking-[0.16em] text-ink/50">Perspective for</span>
            <select
              value={selectedResumeId ?? ''}
              onChange={(event) => setSelectedResumeId(Number(event.target.value))}
              className={fieldClass}
            >
              {resumes.map((resume) => (
                <option key={resume.id} value={resume.id}>
                  {resume.candidate_name ?? 'Unnamed candidate'} — {resume.original_filename}
                </option>
              ))}
            </select>
          </label>
        )}

        {loading ? (
          <div className="animate-pulse space-y-6" aria-busy="true">
            <div className="h-3 w-1/3 bg-blush" />
            <div className="h-10 w-2/3 bg-blush" />
            <div className="h-3 w-full bg-blush/60" />
            <div className="h-3 w-5/6 bg-blush/60" />
          </div>
        ) : resumes.length === 0 ? (
          <EmptyState
            title="There is no profile to read"
            description="Add a resume in your Career Profile, run an analysis, and this page will compare every stored match against it."
            action={
              <Link
                to="/resumes"
                className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
              >
                Add your resume →
              </Link>
            }
          />
        ) : analysis.compared === 0 ? (
          <EmptyState
            title="No matches to compare yet"
            description="Skills demand is counted from the roles your resume has been measured against. Run the analysis and return here."
            action={
              <Link
                to="/resume-matching"
                className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
              >
                Run the analysis →
              </Link>
            }
          />
        ) : (
          <>
            {/* Overview */}
            <section className="grid gap-8 border-b border-line/60 pb-10 sm:grid-cols-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-ink/45">The comparison</p>
                <p className="mt-2 font-serif text-4xl leading-none text-ink">{analysis.compared}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink/55">
                  roles measured against this profile, each contributing its required and preferred
                  skills.
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-ink/45">Already carried</p>
                <p className="mt-2 font-serif text-4xl leading-none text-ink">{analysis.matched.length}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink/55">
                  distinct skills the engine recognised in your resume and matched to work.
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-ink/45">Still asked for</p>
                <p className="mt-2 font-serif text-4xl leading-none text-ink">
                  {analysis.requiredMissing.length}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-ink/55">
                  required skills at least one matched role asks for that were not found in your
                  resume.
                </p>
              </div>
            </section>

            <div className="grid gap-12 lg:grid-cols-[1.5fr_1fr]">
              {/* Demand */}
              <section aria-label="Skills demanded across your matches">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/60 pb-4">
                  <h2 className="font-serif text-3xl leading-tight text-ink">What the work asks for</h2>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-ink/40">
                    {Math.min(14, analysis.demand.length)} of {analysis.demand.length} shown
                  </p>
                </div>

                <ul>
                  {topDemand.map((entry) => {
                    const coverage = entry.required > 0 ? entry.matched / entry.required : null;
                    return (
                      <li key={entry.skill} className="border-b border-line/40 py-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                          <span className="text-sm text-ink">{entry.skill}</span>
                          <span className="text-[10px] uppercase tracking-[0.12em] text-ink/40">
                            {joinMeta([
                              entry.required > 0 ? `${entry.required} required` : null,
                              entry.preferred > 0 ? `${entry.preferred} preferred` : null,
                              entry.matched > 0 ? `${entry.matched} matched` : null,
                              entry.missing > 0 ? `${entry.missing} missing` : null,
                            ])}
                          </span>
                        </div>
                        <div className="mt-2 h-px w-full bg-line/50">
                          <div
                            className={`h-px ${entry.missing > 0 ? 'bg-ink' : 'bg-sage'}`}
                            style={{
                              width: `${Math.max(
                                Math.min(
                                  ((entry.required + entry.preferred) /
                                    Math.max(
                                      ...analysis.demand.map(
                                        (item) => item.required + item.preferred,
                                      ),
                                      1,
                                    )) *
                                    100,
                                  100,
                                ),
                                2,
                              )}%`,
                            }}
                          />
                        </div>
                        {coverage !== null && (
                          <p className="mt-1.5 text-[11px] text-ink/40">
                            Present in {entry.matched} of {entry.required} roles that require it
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <p className="mt-4 text-[11px] leading-relaxed text-ink/40">
                  Bar length shows how often the skill appears in the roles you have been measured
                  against. It is a count of your matches, not a market ranking.
                </p>
              </section>

              {/* Matched + missing */}
              <div className="space-y-12">
                <section aria-label="Skills your resume carries">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/60 pb-4">
                    <h2 className="font-serif text-3xl leading-tight text-ink">Your strengths</h2>
                    <p className="text-[10px] uppercase tracking-[0.14em] text-ink/40">
                      {pluralize(analysis.matched.length, 'skill')}
                    </p>
                  </div>

                  {profile && profile.skills.length === 0 && (
                    <p className="mt-4 text-xs leading-relaxed text-ink/45">
                      No standalone skill list was extracted from the document. The engine still
                      reads skills from the text; the ones it recognised are listed here.
                    </p>
                  )}

                  {analysis.matched.length > 0 ? (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                      {analysis.matched.map(([skill, count]) => (
                        <Tag key={skill} tone="matched" title={`Matched in ${count} role(s)`}>
                          {skill}
                          {count > 1 && <span className="ml-1.5 text-ink/40">×{count}</span>}
                        </Tag>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-4 text-sm leading-relaxed text-ink/50">
                      No skills were recognised as matched across these roles.
                    </p>
                  )}
                </section>

                <section aria-label="Missing required skills">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/60 pb-4">
                    <h2 className="font-serif text-3xl leading-tight text-ink">The sharpest gaps</h2>
                    <p className="text-[10px] uppercase tracking-[0.14em] text-ink/40">
                      Most-requested first
                    </p>
                  </div>

                  {analysis.requiredMissing.length > 0 ? (
                    <ul className="mt-2">
                      {analysis.requiredMissing.slice(0, 8).map((entry) => (
                        <li key={entry.skill} className="border-b border-line/40 py-3.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <span className="text-sm text-ink">{entry.skill}</span>
                            <span className="text-[10px] uppercase tracking-[0.12em] text-ink/40">
                              {entry.missing} of {entry.required} roles
                            </span>
                          </div>
                          {entry.firstMissingMatchId !== null && (
                            <Link
                              to={`/match/${entry.firstMissingMatchId}`}
                              className="mt-1 inline-block text-[11px] text-ink/45 underline decoration-line underline-offset-4 hover:text-ink"
                            >
                              Read the gap in context →
                            </Link>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-4 text-sm leading-relaxed text-ink/50">
                      Every required skill in these roles appears in your resume.
                    </p>
                  )}
                </section>

                {analysis.preferredMissing.length > 0 && (
                  <section aria-label="Preferred skills asked for">
                    <div className="border-b border-line/60 pb-4">
                      <h2 className="font-serif text-2xl leading-tight text-ink">Preferred extras</h2>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-ink/45">
                      Asked for, but never as a requirement. Useful context, not a gate.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {analysis.preferredMissing.slice(0, 12).map((entry) => (
                        <Tag key={entry.skill} tone="preferred">
                          {entry.skill}
                          <span className="ml-1.5 text-ink/35">×{entry.preferred}</span>
                        </Tag>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>

            {/* Resume note */}
            {suggestions && (
              <section aria-label="Resume suggestions" className="border-t border-line/60 pt-8">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-serif text-3xl leading-tight text-ink">
                    A note on your resume
                  </h2>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-ink/40">
                    For {suggestions.jobTitle}
                  </p>
                </div>
                <p className="mt-2 max-w-2xl text-xs leading-relaxed text-ink/45">
                  These suggestions are written for your closest stored match, not for the whole
                  page. Every one must be verified before you use it.
                </p>
                <ul className="mt-5 grid gap-6 sm:grid-cols-3">
                  {suggestions.data.suggestions.slice(0, 3).map((item, index) => (
                    <li key={`${item.category}-${index}`} className="border-t border-line/40 pt-4">
                      <p className="text-[10px] uppercase tracking-[0.14em] text-ink/40">
                        {item.category}
                      </p>
                      <h3 className="mt-1.5 font-serif text-xl leading-snug text-ink">{item.title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-ink/60">{item.detail}</p>
                      <p className="mt-2 text-[11px] leading-relaxed text-ink/40">
                        Verify — {item.verify}
                      </p>
                    </li>
                  ))}
                </ul>
                <Link
                  to={`/match/${suggestions.matchId}`}
                  className="mt-6 inline-block border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
                >
                  Read the full match story →
                </Link>
              </section>
            )}

            <p className="max-w-2xl text-xs leading-relaxed text-ink/40">
              Counts are computed from the stored matches for{' '}
              {selectedResume?.candidate_name ?? selectedResume?.original_filename ?? 'this profile'}.
              A required skill is only marked missing when the matching engine recorded it as
              missing — the page does not infer gaps from the job text alone.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
