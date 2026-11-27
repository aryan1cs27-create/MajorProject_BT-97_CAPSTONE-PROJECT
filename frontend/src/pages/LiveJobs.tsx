import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Pager from '../components/Pager';
import Tag from '../components/Tag';
import { ApiError, api } from '../services/api';
import { formatDate, formatSalary, joinMeta, pluralize } from '../lib/format';
import type {
  ImportSummary,
  Job,
  ProviderCatalog,
  ProviderJob,
  ProviderSearchRequest,
  ProviderSearchResponse,
  ProviderStatus,
} from '../types';

const PAGE_SIZE = 10;

const EMPLOYMENT_TYPES = ['full-time', 'part-time', 'contract', 'internship', 'temporary'] as const;
const WORK_MODES = ['remote', 'hybrid', 'onsite'] as const;
const POSTED_WITHIN = [1, 3, 7, 14, 30] as const;

interface SearchForm {
  query: string;
  city: string;
  state: string;
  category: string;
  employmentType: string;
  workMode: string;
  experience: string;
  minMonthlyPay: string;
  postedWithin: string;
  fresher: boolean;
}

const EMPTY_FORM: SearchForm = {
  query: '',
  city: '',
  state: '',
  category: '',
  employmentType: '',
  workMode: '',
  experience: '',
  minMonthlyPay: '',
  postedWithin: '',
  fresher: false,
};

const fieldClass =
  'mt-1 w-full border-0 border-b border-line bg-transparent px-0 py-2 text-sm text-ink placeholder:text-ink/35 focus:border-ink focus:outline-none';
const labelClass = 'block text-[10px] uppercase tracking-[0.16em] text-ink/50';

function formToPayload(form: SearchForm, page: number): ProviderSearchRequest {
  return {
    query: form.query.trim() || undefined,
    city: form.city.trim() || undefined,
    state: form.state.trim() || undefined,
    category: form.category || undefined,
    employment_type: form.employmentType || undefined,
    work_mode: form.workMode || undefined,
    experience: form.experience ? Number(form.experience) : undefined,
    min_monthly_pay: form.minMonthlyPay ? Number(form.minMonthlyPay) : undefined,
    posted_within_days: form.postedWithin ? Number(form.postedWithin) : undefined,
    fresher: form.fresher || undefined,
    page,
    page_size: PAGE_SIZE,
    ingest: true,
    fetch_details: true,
  };
}

function hasFilters(form: SearchForm): boolean {
  return Boolean(
    form.query.trim() ||
      form.city.trim() ||
      form.state.trim() ||
      form.category ||
      form.employmentType ||
      form.workMode ||
      form.experience ||
      form.minMonthlyPay ||
      form.postedWithin ||
      form.fresher,
  );
}

function providerLabel(name: string | null | undefined): string {
  if (name === 'jobsforce') return 'JobsForce India';
  return name ?? 'Live listing';
}

function ListingStatus({ status }: { status: string | null | undefined }) {
  if (!status) return null;
  const tone = status === 'active' ? 'matched' : status === 'stale' ? 'preferred' : 'muted';
  return <Tag tone={tone}>{status}</Tag>;
}

export default function LiveJobs() {
  // Provider configuration (status only — never credentials)
  const [provider, setProvider] = useState<ProviderStatus | null>(null);
  const [catalog, setCatalog] = useState<ProviderCatalog | null>(null);

  // Live search
  const [form, setForm] = useState<SearchForm>(EMPTY_FORM);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<ProviderSearchResponse | null>(null);
  const [lastSearch, setLastSearch] = useState<ProviderSearchRequest | null>(null);

  // Imported rows stored in MySQL
  const [jobs, setJobs] = useState<Job[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Manual import
  const [showImport, setShowImport] = useState(false);
  const [importFormat, setImportFormat] = useState<'csv' | 'json'>('csv');
  const [importText, setImportText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);

  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const loadImported = useCallback(async (targetPage: number) => {
    setLoading(true);
    try {
      const result = await api.listJobs({
        page: targetPage,
        page_size: PAGE_SIZE,
        source: 'provider',
      });
      setJobs(result.items);
      setTotal(result.total);
      setPage(result.page);
    } catch (error) {
      setMessage({
        kind: 'error',
        text: error instanceof ApiError ? error.message : 'Could not load imported jobs.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadImported(1);
    api
      .getProviderStatuses()
      .then((statuses) => setProvider(statuses.find((item) => item.name === 'jobsforce') ?? null))
      .catch(() => setProvider(null));
    api
      .getProviderCatalog()
      .then(setCatalog)
      .catch(() => setCatalog(null));
  }, [loadImported]);

  const runSearch = useCallback(
    async (payload: ProviderSearchRequest) => {
      setSearching(true);
      setMessage(null);
      try {
        const response = await api.searchProviderJobs(payload);
        setSearchResult(response);
        setLastSearch(payload);
        if (response.results.length === 0) {
          setMessage({
            kind: 'success',
            text: 'The provider returned no listings for these filters.',
          });
        } else {
          const details =
            response.details_fetched > 0
              ? ` Full details fetched for ${pluralize(response.details_fetched, 'listing')}.`
              : '';
          setMessage({
            kind: 'success',
            text: `${response.created} new and ${response.updated} updated listing(s) saved.${details}`,
          });
          if (response.created > 0 || response.updated > 0) await loadImported(1);
        }
      } catch (error) {
        setMessage({
          kind: 'error',
          text: error instanceof ApiError ? error.message : 'The provider search failed.',
        });
      } finally {
        setSearching(false);
      }
    },
    [loadImported],
  );

  const onSearch = async (event: FormEvent) => {
    event.preventDefault();
    if (!hasFilters(form)) return;
    await runSearch(formToPayload(form, 1));
  };

  const onImport = async (event: FormEvent) => {
    event.preventDefault();
    setImporting(true);
    setMessage(null);
    setImportSummary(null);
    try {
      const summary =
        importFormat === 'csv'
          ? await api.importJobsCsv(importText)
          : await api.importJobsJson(parseJsonJobs(importText));
      setImportSummary(summary);
      if (summary.created > 0 || summary.updated > 0) {
        setMessage({
          kind: 'success',
          text: `Imported ${summary.created} new job(s), updated ${summary.updated}.`,
        });
        await loadImported(1);
      }
    } catch (error) {
      if (error instanceof SyntaxError) {
        setImportSummary({
          total_rows: 0,
          valid_rows: 0,
          invalid_rows: 0,
          created: 0,
          updated: 0,
          skipped: 0,
          errors: [`Invalid JSON: ${error.message}`],
          messages: [],
        });
      } else {
        setMessage({
          kind: 'error',
          text: error instanceof ApiError ? error.message : 'The import failed.',
        });
      }
    } finally {
      setImporting(false);
    }
  };

  const onDelete = async (job: Job) => {
    if (!window.confirm(`Remove “${job.title}” at ${job.company} from the journal?`)) return;
    try {
      await api.deleteJob(job.id);
      setMessage({ kind: 'success', text: `Removed “${job.title}”.` });
      void loadImported(jobs.length === 1 && page > 1 ? page - 1 : page);
    } catch (error) {
      setMessage({
        kind: 'error',
        text: error instanceof ApiError ? error.message : 'Could not remove the listing.',
      });
    }
  };

  const cityOptions = useMemo(() => (catalog?.cities ?? []).map((city) => city.name), [catalog]);

  return (
    <div>
      <PageHeader
        kicker="The Live Desk · JobsForce India"
        title="Fresh from the market."
        standfirst="Search the live listings, save what belongs in your journal and carry it into the matching workflow. Every listing keeps its original source and application link."
        meta={
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-4 text-[11px] uppercase tracking-[0.14em] text-ink/45">
            <span>
              {provider === null
                ? 'Checking the provider…'
                : provider.configured
                  ? `${providerLabel(provider.name)} available`
                  : 'Provider unavailable'}
            </span>
            <span>
              {catalog?.total_jobs != null
                ? `${catalog.total_jobs.toLocaleString()} listings in the catalog`
                : 'Catalog not reported'}
            </span>
          </div>
        }
      />

      <div className="mt-8 space-y-10">
        {message && <Alert kind={message.kind}>{message.text}</Alert>}

        {provider && !provider.configured && (
          <Alert kind="note">{provider.message ?? 'The live provider is not configured.'}</Alert>
        )}

        <section aria-label="Provider note" className="flex flex-wrap items-start justify-between gap-4 border-b border-line/60 pb-6">
          <p className="max-w-2xl text-sm leading-relaxed text-ink/60">
            JobsForce India is the only external source. Listings are stored exactly as published;
            MatchWise never rewrites the employer, pay or location. Import your own CSV or JSON when
            you need a different set.
          </p>
          <button
            type="button"
            onClick={() => setShowImport((open) => !open)}
            className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
          >
            {showImport ? 'Close importer' : 'Import CSV / JSON'}
          </button>
        </section>

        {/* Search */}
        <form onSubmit={onSearch} aria-label="Search live jobs">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-3xl leading-tight text-ink">Search the wire</h2>
            <span className="text-[10px] uppercase tracking-[0.16em] text-ink/40">
              At least one filter is required
            </span>
          </div>

          <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block sm:col-span-2 lg:col-span-1">
              <span className={labelClass}>Keywords</span>
              <input
                type="text"
                value={form.query}
                onChange={(event) => setForm({ ...form, query: event.target.value })}
                placeholder="e.g. Python Developer"
                maxLength={200}
                className={`${fieldClass} !text-lg`}
              />
            </label>
            <label className="block">
              <span className={labelClass}>City</span>
              <input
                type="text"
                list="live-job-cities"
                value={form.city}
                onChange={(event) => setForm({ ...form, city: event.target.value })}
                placeholder="e.g. Bengaluru"
                maxLength={80}
                className={fieldClass}
              />
              <datalist id="live-job-cities">
                {cityOptions.map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className={labelClass}>Category</span>
              <select
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
                className={fieldClass}
              >
                <option value="">Any category</option>
                {(catalog?.categories ?? []).map((entry) => (
                  <option key={entry.name} value={entry.name}>
                    {entry.name}
                    {entry.jobs != null ? ` (${entry.jobs})` : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => setShowMoreFilters((value) => !value)}
            aria-expanded={showMoreFilters}
            className="mt-6 text-[11px] uppercase tracking-[0.14em] text-ink/55 underline decoration-line underline-offset-4 hover:text-ink"
          >
            {showMoreFilters ? 'Fewer filters' : 'More filters'}
          </button>

          {showMoreFilters && (
            <div className="mt-5 grid gap-x-8 gap-y-5 border-t border-line/40 pt-5 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block">
                <span className={labelClass}>State</span>
                <input
                  type="text"
                  value={form.state}
                  onChange={(event) => setForm({ ...form, state: event.target.value })}
                  placeholder="e.g. Karnataka"
                  maxLength={80}
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Employment type</span>
                <select
                  value={form.employmentType}
                  onChange={(event) => setForm({ ...form, employmentType: event.target.value })}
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
              <label className="block">
                <span className={labelClass}>Work mode</span>
                <select
                  value={form.workMode}
                  onChange={(event) => setForm({ ...form, workMode: event.target.value })}
                  className={fieldClass}
                >
                  <option value="">Any</option>
                  {WORK_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={labelClass}>Experience (years)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={form.experience}
                  onChange={(event) => setForm({ ...form, experience: event.target.value })}
                  placeholder="e.g. 3"
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Minimum monthly pay (INR)</span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={form.minMonthlyPay}
                  onChange={(event) => setForm({ ...form, minMonthlyPay: event.target.value })}
                  placeholder="e.g. 30000"
                  className={fieldClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Posted within</span>
                <select
                  value={form.postedWithin}
                  onChange={(event) => setForm({ ...form, postedWithin: event.target.value })}
                  className={fieldClass}
                >
                  <option value="">Any time</option>
                  {POSTED_WITHIN.map((days) => (
                    <option key={days} value={days}>
                      {days} day(s)
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-end gap-2 pb-2 text-sm text-ink/70">
                <input
                  type="checkbox"
                  checked={form.fresher}
                  onChange={(event) => setForm({ ...form, fresher: event.target.checked })}
                  className="h-3.5 w-3.5 border-line text-ink accent-ink"
                />
                Fresher-friendly only
              </label>
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center gap-6">
            <button
              type="submit"
              disabled={searching || !hasFilters(form)}
              className="bg-ink px-5 py-2.5 text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-ink/90 disabled:opacity-40"
            >
              {searching ? 'Searching…' : 'Search live jobs'}
            </button>
            <button
              type="button"
              onClick={() => setForm(EMPTY_FORM)}
              className="text-[11px] uppercase tracking-[0.14em] text-ink/50 underline decoration-line underline-offset-4 hover:text-ink"
            >
              Reset filters
            </button>
          </div>
        </form>

        {/* Importer */}
        {showImport && (
          <form onSubmit={onImport} className="border-y border-line/60 py-6">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="font-serif text-2xl text-ink">Import listings</h2>
              <div className="flex items-center gap-4">
                {(['csv', 'json'] as const).map((format) => (
                  <button
                    key={format}
                    type="button"
                    onClick={() => setImportFormat(format)}
                    aria-pressed={importFormat === format}
                    className={`text-[11px] uppercase tracking-[0.14em] ${
                      importFormat === format
                        ? 'border-b border-ink text-ink'
                        : 'text-ink/40 hover:text-ink'
                    }`}
                  >
                    {format}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-3 max-w-2xl text-xs leading-relaxed text-ink/50">
              {importFormat === 'csv'
                ? 'CSV needs a header row with at least: title, company, description. Optional: location, required_skills, preferred_skills, minimum_experience, employment_type.'
                : 'JSON must be an array of objects with at least title, company and description.'}
            </p>

            <textarea
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              rows={8}
              spellCheck={false}
              placeholder={
                importFormat === 'csv'
                  ? 'title,company,description,location,required_skills\nData Engineer,Acme,Build pipelines,Remote,"Python, SQL"'
                  : '[{"title": "Data Engineer", "company": "Acme", "description": "Build pipelines"}]'
              }
              className="mt-4 w-full border border-line bg-white px-4 py-3 font-mono text-xs leading-relaxed text-ink placeholder:text-ink/30 focus:border-ink focus:outline-none"
            />

            <div className="mt-4 flex flex-wrap items-center gap-4">
              <button
                type="submit"
                disabled={importing || !importText.trim()}
                className="bg-ink px-5 py-2.5 text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-ink/90 disabled:opacity-40"
              >
                {importing ? 'Importing…' : 'Run import'}
              </button>
              <span className="text-[11px] text-ink/40">Existing rows are updated, never duplicated.</span>
            </div>

            {importSummary && (
              <div className="mt-5 border-t border-line/50 pt-4 text-sm text-ink/70">
                <p>
                  {importSummary.total_rows} row(s): {importSummary.created} created,{' '}
                  {importSummary.updated} updated, {importSummary.skipped} skipped,{' '}
                  {importSummary.invalid_rows} invalid.
                </p>
                {importSummary.errors.length > 0 && (
                  <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-ink">
                    {importSummary.errors.map((error) => (
                      <li key={error}>{error}</li>
                    ))}
                  </ul>
                )}
                {importSummary.messages.length > 0 && (
                  <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-ink/50">
                    {importSummary.messages.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </form>
        )}

        {/* Live search results */}
        {searchResult && (
          <section aria-label="Live search results">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/60 pb-4">
              <h2 className="font-serif text-3xl leading-tight text-ink">
                {searchResult.query ? `“${searchResult.query}”` : 'Filtered listings'}
              </h2>
              <p className="text-[10px] uppercase tracking-[0.16em] text-ink/40">
                {joinMeta([
                  searchResult.city || searchResult.state || 'India',
                  `page ${searchResult.page}`,
                  `${searchResult.results.length} shown`,
                  searchResult.total_available != null
                    ? `of ${searchResult.total_available} matching`
                    : null,
                ])}
              </p>
            </div>

            {searchResult.results.length === 0 ? (
              <EmptyState
                title="Nothing on the wire"
                description="Try broader keywords, another city, or remove the experience, pay and fresher filters."
              />
            ) : (
              <ul>
                {searchResult.results.map((result) => (
                  <LiveResult key={result.provider_job_id} result={result} />
                ))}
              </ul>
            )}

            <div className="mt-6 flex items-center justify-between gap-4">
              <button
                type="button"
                disabled={searching || searchResult.page <= 1 || !lastSearch}
                onClick={() => {
                  if (lastSearch) void runSearch({ ...lastSearch, page: searchResult.page - 1 });
                }}
                className="text-[11px] uppercase tracking-[0.14em] text-ink hover:text-ink/60 disabled:opacity-30"
              >
                ← Previous page
              </button>
              <button
                type="button"
                disabled={searching || !searchResult.has_more || !lastSearch}
                onClick={() => {
                  if (lastSearch) void runSearch({ ...lastSearch, page: searchResult.page + 1 });
                }}
                className="text-[11px] uppercase tracking-[0.14em] text-ink hover:text-ink/60 disabled:opacity-30"
              >
                Next page →
              </button>
            </div>

            {(searchResult.notes.length > 0 || searchResult.provider_notes.length > 0) && (
              <ul className="mt-5 space-y-1 text-[11px] leading-relaxed text-ink/40">
                {[...searchResult.notes, ...searchResult.provider_notes].map((note) => (
                  <li key={note}>— {note}</li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Imported listings */}
        <section aria-label="Imported jobs">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/60 pb-4">
            <h2 className="font-serif text-3xl leading-tight text-ink">In your journal</h2>
            <p className="text-[10px] uppercase tracking-[0.16em] text-ink/40">
              {loading ? 'Reading…' : `${total} imported`}
            </p>
          </div>

          {loading ? (
            <div className="mt-2" aria-busy="true">
              {[0, 1, 2].map((row) => (
                <div key={row} className="animate-pulse space-y-3 border-b border-line/40 py-6">
                  <div className="h-6 w-1/2 bg-blush" />
                  <div className="h-2 w-1/3 bg-blush/60" />
                </div>
              ))}
            </div>
          ) : jobs.length === 0 ? (
            <EmptyState
              title="No imported listings yet"
              description="Run a live search above or import a CSV/JSON file. Manually written listings live in the Job Journal and are never overwritten by imports."
              action={
                <Link
                  to="/jobs"
                  className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink hover:border-ink"
                >
                  Visit the Job Journal →
                </Link>
              }
            />
          ) : (
            <ul>
              {jobs.map((job) => (
                <li key={job.id} className="border-b border-line/60 py-6">
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                        {job.listing_url ? (
                          <a
                            href={job.listing_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-serif text-2xl leading-snug text-ink hover:text-ink/80"
                          >
                            {job.title} <span className="text-[0.6em] align-middle">↗</span>
                          </a>
                        ) : (
                          <h3 className="font-serif text-2xl leading-snug text-ink">{job.title}</h3>
                        )}
                        <Tag tone="matched">{providerLabel(job.provider)}</Tag>
                        <ListingStatus status={job.listing_status} />
                        {job.employment_type && <Tag tone="preferred">{job.employment_type}</Tag>}
                        {job.work_mode && <Tag tone="preferred">{job.work_mode}</Tag>}
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink/55">
                        {joinMeta([
                          job.company,
                          job.location,
                          job.category,
                          formatSalary(job) || null,
                          job.posted_date ? `posted ${formatDate(job.posted_date)}` : null,
                          job.expires_date ? `closes ${formatDate(job.expires_date)}` : null,
                        ])}
                      </p>
                      {job.hiring_type === 'agency' && (
                        <p className="mt-1 text-[11px] italic text-ink/45">
                          Agency listing · client confidential
                        </p>
                      )}
                      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] uppercase tracking-[0.12em]">
                        {job.application_url && (
                          <a
                            href={job.application_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
                          >
                            Apply on source ↗
                          </a>
                        )}
                        <Link
                          to={`/resume-matching?job=${job.id}`}
                          className="text-ink/55 underline decoration-line underline-offset-4 hover:text-ink"
                        >
                          Measure fit
                        </Link>
                        <Link
                          to="/jobs"
                          className="text-ink/55 underline decoration-line underline-offset-4 hover:text-ink"
                        >
                          Find in journal
                        </Link>
                        <button
                          type="button"
                          onClick={() => void onDelete(job)}
                          className="text-ink/35 underline decoration-line underline-offset-4 hover:text-ink"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <Pager
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPageChange={(next) => void loadImported(next)}
          />
        </section>
      </div>
    </div>
  );
}

function LiveResult({ result }: { result: ProviderJob }) {
  const salary = formatSalary(result);

  return (
    <li className="border-b border-line/60 py-6">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
            {result.listing_url ? (
              <a
                href={result.listing_url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-serif text-2xl leading-snug text-ink hover:text-ink/80"
              >
                {result.title} <span className="text-[0.6em] align-middle">↗</span>
              </a>
            ) : (
              <h3 className="font-serif text-2xl leading-snug text-ink">{result.title}</h3>
            )}
            <Tag tone="matched">{providerLabel(result.provider)}</Tag>
            <ListingStatus status={result.listing_status} />
            {result.employment_type && <Tag tone="preferred">{result.employment_type}</Tag>}
            {result.work_mode && <Tag tone="preferred">{result.work_mode}</Tag>}
            {result.category && <Tag>{result.category}</Tag>}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-ink/55">
            {joinMeta([
              result.company,
              result.location,
              salary || null,
              result.posted_date ? `posted ${formatDate(result.posted_date)}` : null,
              result.expires_date ? `closes ${formatDate(result.expires_date)}` : null,
            ])}
          </p>
          {result.hiring_type === 'agency' && (
            <p className="mt-1 text-[11px] italic text-ink/45">Agency listing · client confidential</p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] uppercase tracking-[0.12em]">
            {result.application_url && (
              <a
                href={result.application_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
              >
                Apply on source ↗
              </a>
            )}
            {result.job_id != null && (
              <Link
                to={`/resume-matching?job=${result.job_id}`}
                className="text-ink/55 underline decoration-line underline-offset-4 hover:text-ink"
              >
                Measure fit
              </Link>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

/** Parse the textarea as a JSON array, surfacing a readable syntax error. */
function parseJsonJobs(text: string): unknown[] {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data)) {
    throw new SyntaxError('The JSON payload must be an array of job objects.');
  }
  return data;
}
