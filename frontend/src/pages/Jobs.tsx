import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Pager from '../components/Pager';
import Score, { ScoreBar } from '../components/Score';
import Tag from '../components/Tag';
import { ApiError, api } from '../services/api';
import { formatDate, formatSalary, joinMeta, pluralize } from '../lib/format';
import type { Job, JobFilters, JobInput, MatchResult, ResumeSummary } from '../types';

const PAGE_SIZE = 10;

const EMPLOYMENT_TYPES = ['full-time', 'part-time', 'contract', 'internship', 'temporary'] as const;

const EMPTY_FORM: JobInput = {
  title: '',
  company: '',
  location: '',
  description: '',
  required_skills: [],
  preferred_skills: [],
  provider: null,
  provider_job_id: null,
  application_url: null,
  minimum_experience: null,
  employment_type: null,
};

interface FilterState {
  title: string;
  company: string;
  location: string;
  employment_type: string;
}

const EMPTY_FILTERS: FilterState = {
  title: '',
  company: '',
  location: '',
  employment_type: '',
};

function parseSkills(value: string): string[] {
  return value
    .split(',')
    .map((skill) => skill.trim())
    .filter(Boolean);
}

const fieldClass =
  'mt-1 w-full border-0 border-b border-line bg-transparent px-0 py-2 text-sm text-ink placeholder:text-ink/35 focus:border-ink focus:outline-none';

const labelClass = 'block text-[10px] uppercase tracking-[0.16em] text-ink/50';

export default function Jobs() {
  // Listings
  const [jobs, setJobs] = useState<Job[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  // Filters (draft form vs. applied query)
  const [draft, setDraft] = useState<FilterState>(EMPTY_FILTERS);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [showRefine, setShowRefine] = useState(false);

  // Match scores for the selected profile
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [resumeId, setResumeId] = useState<number | null>(null);
  const [scores, setScores] = useState<Record<number, MatchResult>>({});
  const [scoreState, setScoreState] = useState<'idle' | 'loading' | 'ready' | 'none'>('idle');

  // Listing editor
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<JobInput>(EMPTY_FORM);
  const [requiredSkillsText, setRequiredSkillsText] = useState('');
  const [preferredSkillsText, setPreferredSkillsText] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    async (targetPage: number, query: FilterState) => {
      setLoading(true);
      try {
        const params: JobFilters = {
          page: targetPage,
          page_size: PAGE_SIZE,
          title: query.title.trim() || undefined,
          company: query.company.trim() || undefined,
          location: query.location.trim() || undefined,
          employment_type: query.employment_type || undefined,
        };
        const result = await api.listJobs(params);
        setJobs(result.items);
        setTotal(result.total);
        setPage(result.page);
        setExpandedId(null);
      } catch (error) {
        setMessage({
          kind: 'error',
          text: error instanceof ApiError ? error.message : 'Could not load the journal.',
        });
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load(1, filters);
  }, [load, filters]);

  useEffect(() => {
    api
      .listResumes(1, 100)
      .then((result) => {
        setResumes(result.items);
        setResumeId((current) => current ?? result.items[0]?.id ?? null);
      })
      .catch(() => setResumes([]));
  }, []);

  useEffect(() => {
    if (resumeId === null) {
      setScores({});
      setScoreState('idle');
      return;
    }
    let cancelled = false;
    setScoreState('loading');
    api
      .getMatchesForResume(resumeId, 1, 100, 'engine')
      .then((response) => {
        if (cancelled) return;
        const map: Record<number, MatchResult> = {};
        response.items.forEach((match) => {
          map[match.job_id] = match;
        });
        setScores(map);
        setScoreState(response.total > 0 ? 'ready' : 'none');
      })
      .catch((error) => {
        if (cancelled) return;
        setScores({});
        setScoreState(error instanceof ApiError && error.status === 404 ? 'none' : 'idle');
      });
    return () => {
      cancelled = true;
    };
  }, [resumeId]);

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    const unchanged =
      draft.title === filters.title &&
      draft.company === filters.company &&
      draft.location === filters.location &&
      draft.employment_type === filters.employment_type;
    if (unchanged) {
      void load(1, filters);
    } else {
      setFilters({ ...draft });
    }
  };

  const onClear = () => {
    setDraft(EMPTY_FILTERS);
    setFilters({ ...EMPTY_FILTERS });
  };

  const onCreate = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);

    if (!form.title.trim() || !form.company.trim() || !form.description.trim()) {
      setMessage({ kind: 'error', text: 'Title, company and description are required.' });
      return;
    }

    setSaving(true);
    try {
      const created = await api.createJob({
        ...form,
        title: form.title.trim(),
        company: form.company.trim(),
        location: form.location?.trim() || null,
        description: form.description.trim(),
        required_skills: parseSkills(requiredSkillsText),
        preferred_skills: parseSkills(preferredSkillsText),
      });
      setMessage({ kind: 'success', text: `Published “${created.title}” at ${created.company}.` });
      setForm(EMPTY_FORM);
      setRequiredSkillsText('');
      setPreferredSkillsText('');
      setShowForm(false);
      await load(1, filters);
    } catch (error) {
      setMessage({
        kind: 'error',
        text: error instanceof ApiError ? error.message : 'Could not publish the listing.',
      });
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async (job: Job) => {
    if (!window.confirm(`Remove “${job.title}” at ${job.company} from the journal?`)) return;
    try {
      await api.deleteJob(job.id);
      setMessage({ kind: 'success', text: `Removed “${job.title}”.` });
      await load(jobs.length === 1 && page > 1 ? page - 1 : page, filters);
    } catch (error) {
      setMessage({
        kind: 'error',
        text: error instanceof ApiError ? error.message : 'Could not remove the listing.',
      });
    }
  };

  const activeFilterCount = Object.values(filters).filter(Boolean).length;
  const selectedResume = resumes.find((resume) => resume.id === resumeId) ?? null;
  const scoredCount = Object.keys(scores).length;

  return (
    <div>
      <PageHeader
        kicker="The Job Journal"
        title="Opportunities, considered."
        standfirst="A reading of every role in the journal — titles lead, the metadata follows, and where your resume has been measured against a role, the score sits quietly beside it."
        meta={
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-4 text-[11px] uppercase tracking-[0.14em] text-ink/45">
            <span>
              {total} {total === 1 ? 'listing' : 'listings'} · newest first
            </span>
            <span>
              {scoreState === 'ready'
                ? `${scoredCount} scored against ${selectedResume?.candidate_name ?? 'your resume'}`
                : scoreState === 'loading'
                  ? 'Reading stored matches…'
                  : 'No match scores yet'}
            </span>
          </div>
        }
      />

      <div className="mt-8 space-y-6">
        {message && <Alert kind={message.kind}>{message.text}</Alert>}

        <form onSubmit={onSearch} className="border-y border-line/60 py-5">
          <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
            <label className="block">
              <span className={labelClass}>Search the journal</span>
              <input
                type="text"
                value={draft.title}
                onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                placeholder="A title, a discipline, a word from the role"
                className={`${fieldClass} !text-lg`}
              />
            </label>
            <div className="flex items-center gap-5 sm:pb-1">
              <button
                type="submit"
                className="bg-ink px-5 py-2.5 text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-ink/90"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => setShowRefine((value) => !value)}
                aria-expanded={showRefine}
                className="text-[11px] uppercase tracking-[0.14em] text-ink/60 transition-colors hover:text-ink"
              >
                {showRefine ? 'Fewer filters' : `Refine${activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}`}
              </button>
            </div>
          </div>

          {showRefine && (
            <div className="mt-6 grid gap-5 border-t border-line/40 pt-5 sm:grid-cols-3">
              <label className="block">
                <span className={labelClass}>Company</span>
                <input
                  type="text"
                  value={draft.company}
                  onChange={(event) => setDraft({ ...draft, company: event.target.value })}
                  placeholder="e.g. Northwind"
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Location</span>
                <input
                  type="text"
                  value={draft.location}
                  onChange={(event) => setDraft({ ...draft, location: event.target.value })}
                  placeholder="e.g. Remote"
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Employment type</span>
                <select
                  value={draft.employment_type}
                  onChange={(event) => setDraft({ ...draft, employment_type: event.target.value })}
                  className={fieldClass}
                >
                  <option value="">Any</option>
                  {EMPLOYMENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-line/40 pt-4">
            <label className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-ink/45">
              Scored against
              {resumes.length > 0 ? (
                <select
                  value={resumeId ?? ''}
                  onChange={(event) => setResumeId(Number(event.target.value))}
                  className="max-w-[16rem] border-0 border-b border-line bg-transparent px-0 py-1 text-xs normal-case tracking-normal text-ink focus:border-ink focus:outline-none"
                >
                  {resumes.map((resume) => (
                    <option key={resume.id} value={resume.id}>
                      {resume.candidate_name ?? resume.original_filename}
                    </option>
                  ))}
                </select>
              ) : (
                <Link to="/resumes" className="normal-case tracking-normal text-ink underline decoration-line underline-offset-4">
                  Add a resume to see scores
                </Link>
              )}
            </label>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="text-[11px] uppercase tracking-[0.14em] text-ink/50 underline decoration-line underline-offset-4 hover:text-ink"
              >
                Clear filters
              </button>
            )}
          </div>
        </form>

        {showForm && (
          <form onSubmit={onCreate} className="border-y border-line/60 py-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="font-serif text-2xl text-ink">Add a listing to the journal</h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-[11px] uppercase tracking-[0.14em] text-ink/50 hover:text-ink"
              >
                Close
              </button>
            </div>

            <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2">
              <label className="block">
                <span className={labelClass}>Title *</span>
                <input
                  type="text"
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  maxLength={255}
                  className={fieldClass}
                  required
                />
              </label>
              <label className="block">
                <span className={labelClass}>Company *</span>
                <input
                  type="text"
                  value={form.company}
                  onChange={(event) => setForm({ ...form, company: event.target.value })}
                  maxLength={255}
                  className={fieldClass}
                  required
                />
              </label>
              <label className="block">
                <span className={labelClass}>Location</span>
                <input
                  type="text"
                  value={form.location ?? ''}
                  onChange={(event) => setForm({ ...form, location: event.target.value })}
                  maxLength={255}
                  placeholder="Optional"
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Employment type</span>
                <select
                  value={form.employment_type ?? ''}
                  onChange={(event) =>
                    setForm({ ...form, employment_type: event.target.value || null })
                  }
                  className={fieldClass}
                >
                  <option value="">Not specified</option>
                  {EMPLOYMENT_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={labelClass}>Minimum experience (years)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={form.minimum_experience ?? ''}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      minimum_experience:
                        event.target.value === '' ? null : Number(event.target.value),
                    })
                  }
                  placeholder="Optional"
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Required skills</span>
                <input
                  type="text"
                  value={requiredSkillsText}
                  onChange={(event) => setRequiredSkillsText(event.target.value)}
                  placeholder="Comma separated, e.g. Python, SQL"
                  className={fieldClass}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className={labelClass}>Preferred skills</span>
                <input
                  type="text"
                  value={preferredSkillsText}
                  onChange={(event) => setPreferredSkillsText(event.target.value)}
                  placeholder="Comma separated, e.g. Docker, pytest"
                  className={fieldClass}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className={labelClass}>Description *</span>
                <textarea
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                  rows={5}
                  className={`${fieldClass} leading-relaxed`}
                  required
                />
              </label>
            </div>

            <div className="mt-6 flex items-center gap-5">
              <button
                type="submit"
                disabled={saving}
                className="bg-ink px-5 py-2.5 text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-ink/90 disabled:opacity-50"
              >
                {saving ? 'Publishing…' : 'Publish listing'}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-[11px] uppercase tracking-[0.14em] text-ink/50 hover:text-ink"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <section aria-label="Job listings">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[10px] uppercase tracking-[0.2em] text-ink/45">
              {filters.title || filters.company || filters.location || filters.employment_type
                ? 'Filtered listings'
                : 'The listings'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm((value) => !value)}
              className="text-[11px] uppercase tracking-[0.14em] text-ink/55 underline decoration-line underline-offset-4 hover:text-ink"
            >
              {showForm ? 'Close editor' : 'Add a listing'}
            </button>
          </div>

          {loading ? (
            <div className="mt-4 space-y-6" aria-busy="true">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="animate-pulse space-y-3 border-b border-line/40 py-6">
                  <div className="h-7 w-1/2 bg-blush" />
                  <div className="h-2 w-1/3 bg-blush/60" />
                  <div className="h-2 w-2/3 bg-blush/50" />
                </div>
              ))}
            </div>
          ) : jobs.length === 0 ? (
            <EmptyState
              title={total === 0 ? 'The journal is empty' : 'Nothing matches that reading'}
              description={
                total === 0
                  ? 'Add a listing, or bring live roles in from the Live Desk — every row is stored in MySQL and can be matched.'
                  : 'Try a broader title, another location, or clear the filters to return to the full journal.'
              }
              action={
                total === 0 ? (
                  <Link
                    to="/live-jobs"
                    className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
                  >
                    Visit the Live Desk →
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={onClear}
                    className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
                  >
                    Clear filters
                  </button>
                )
              }
            />
          ) : (
            <ul className="mt-3">
              {jobs.map((job, index) => {
                const match = scores[job.id];
                const expanded = expandedId === job.id;
                const salary = formatSalary(job);
                return (
                  <li key={job.id} className="border-b border-line/60">
                    <div className="grid gap-5 py-7 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-6">
                      <span className="hidden pt-1.5 text-[10px] uppercase tracking-[0.18em] text-ink/30 sm:block">
                        {String((page - 1) * PAGE_SIZE + index + 1).padStart(2, '0')}
                      </span>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                          {match ? (
                            <Link to={`/match/${match.id}`} className="group">
                              <h3 className="font-serif text-2xl leading-snug text-ink transition-colors group-hover:text-ink/80 sm:text-3xl">
                                {job.title}
                              </h3>
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setExpandedId(expanded ? null : job.id)}
                              className="text-left font-serif text-2xl leading-snug text-ink transition-colors hover:text-ink/80 sm:text-3xl"
                            >
                              {job.title}
                            </button>
                          )}
                          {job.is_sample && <Tag tone="preferred">Sample data</Tag>}
                          {job.employment_type && <Tag tone="preferred">{job.employment_type}</Tag>}
                        </div>

                        <p className="mt-1.5 text-xs leading-relaxed text-ink/55">
                          {joinMeta([
                            job.company,
                            job.location,
                            job.work_mode,
                            job.minimum_experience !== null
                              ? `${job.minimum_experience}+ yrs`
                              : null,
                            salary || null,
                          ])}
                        </p>

                        {(job.required_skills.length > 0 || job.preferred_skills.length > 0) && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {job.required_skills.slice(0, 6).map((skill) => (
                              <Tag
                                key={skill}
                                tone={match?.matched_skills.includes(skill) ? 'matched' : 'default'}
                              >
                                {skill}
                              </Tag>
                            ))}
                            {job.preferred_skills.slice(0, 3).map((skill) => (
                              <Tag key={`pref-${skill}`} tone="preferred" title="Preferred skill">
                                {skill}
                              </Tag>
                            ))}
                            {job.required_skills.length > 6 && (
                              <Tag tone="muted">+{job.required_skills.length - 6}</Tag>
                            )}
                          </div>
                        )}

                        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] uppercase tracking-[0.12em]">
                          <button
                            type="button"
                            onClick={() => setExpandedId(expanded ? null : job.id)}
                            className="text-ink/55 underline decoration-line underline-offset-4 hover:text-ink"
                          >
                            {expanded ? 'Close abstract' : 'Read abstract'}
                          </button>
                          {match ? (
                            <Link
                              to={`/match/${match.id}`}
                              className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
                            >
                              Match story →
                            </Link>
                          ) : (
                            <Link
                              to={`/resume-matching?job=${job.id}`}
                              className="text-ink/55 underline decoration-line underline-offset-4 hover:text-ink"
                            >
                              Measure fit
                            </Link>
                          )}
                          {job.application_url && (
                            <a
                              href={job.application_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-ink/55 underline decoration-line underline-offset-4 hover:text-ink"
                            >
                              Apply ↗
                            </a>
                          )}
                          {job.listing_url && (
                            <a
                              href={job.listing_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-ink/55 underline decoration-line underline-offset-4 hover:text-ink"
                            >
                              Source ↗
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void onDelete(job)}
                            className="text-ink/35 underline decoration-line underline-offset-4 hover:text-ink"
                          >
                            Remove
                          </button>
                          <span className="text-ink/30">
                            Added {formatDate(job.created_at)}
                          </span>
                        </div>

                        {expanded && (
                          <div className="rise mt-5 max-w-2xl border-l border-line/60 pl-5">
                            <p className="whitespace-pre-wrap text-sm leading-[1.8] text-ink/70">
                              {job.description}
                            </p>
                            {job.preferred_skills.length > 0 && (
                              <p className="mt-4 text-xs leading-relaxed text-ink/50">
                                Preferred: {job.preferred_skills.join(', ')}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex items-start justify-between gap-4 sm:flex-col sm:items-end">
                        {match ? (
                          <>
                            <Score value={match.final_score} size="md" label="match" />
                            <ScoreBar value={match.final_score} className="w-28" />
                            <p className="text-[10px] uppercase tracking-[0.14em] text-ink/35">
                              {pluralize(match.matched_skills.length, 'skill')} matched
                            </p>
                          </>
                        ) : (
                          <p className="max-w-[9rem] text-right text-[10px] uppercase leading-relaxed tracking-[0.12em] text-ink/30">
                            {scoreState === 'loading' ? 'Reading…' : 'Not yet scored'}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <Pager
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPageChange={(next) => void load(next, filters)}
          />
        </section>
      </div>
    </div>
  );
}
