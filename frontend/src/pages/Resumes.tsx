import { useCallback, useEffect, useState, type DragEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

import Alert from '../components/Alert';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Pager from '../components/Pager';
import Tag from '../components/Tag';
import { ApiError, api } from '../services/api';
import { formatBytes, formatDateTime, joinMeta, pluralize } from '../lib/format';
import type { ResumeDetail, ResumeSummary } from '../types';

const PAGE_SIZE = 10;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = '.pdf,.docx';

const STATUS_LABELS: Record<string, string> = {
  processed: 'Analysed',
  no_text: 'No text found',
  pending: 'Pending',
  failed: 'Failed',
};

export default function Resumes() {
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // The most recent profile, read for the page overview
  const [profile, setProfile] = useState<ResumeDetail | null>(null);

  // Upload
  const [file, setFile] = useState<File | null>(null);
  const [candidateName, setCandidateName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Expanded analysis
  const [openId, setOpenId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ResumeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async (targetPage: number) => {
    setLoading(true);
    try {
      const result = await api.listResumes(targetPage, PAGE_SIZE);
      setResumes(result.items);
      setTotal(result.total);
      setPage(result.page);
      if (targetPage === 1 && result.items[0]) {
        api
          .getResume(result.items[0].id)
          .then(setProfile)
          .catch(() => setProfile(null));
      } else if (result.items.length === 0) {
        setProfile(null);
      }
    } catch (error) {
      setMessage({
        kind: 'error',
        text: error instanceof ApiError ? error.message : 'Could not load your profiles.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(1);
  }, [load]);

  const onPickFile = (selected: File | null) => {
    setMessage(null);
    if (selected && !selected.name.toLowerCase().match(/\.(pdf|docx)$/)) {
      setMessage({ kind: 'error', text: 'Only PDF and DOCX documents are accepted.' });
      setFile(null);
      return;
    }
    if (selected && selected.size > MAX_FILE_BYTES) {
      setMessage({ kind: 'error', text: 'That document is larger than the 5 MB limit.' });
      setFile(null);
      return;
    }
    setFile(selected);
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    onPickFile(event.dataTransfer.files?.[0] ?? null);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setMessage(null);

    if (!file) {
      setMessage({ kind: 'error', text: 'Choose a PDF or DOCX document first.' });
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const created = await api.uploadResume(file, candidateName, setProgress);
      setMessage({
        kind: 'success',
        text: `“${created.original_filename}” is on file — ${created.extracted_chars} characters extracted, status: ${
          STATUS_LABELS[created.processing_status] ?? created.processing_status
        }.`,
      });
      setFile(null);
      setCandidateName('');
      const input = document.getElementById('resume-file') as HTMLInputElement | null;
      if (input) input.value = '';
      await load(1);
    } catch (error) {
      setMessage({
        kind: 'error',
        text: error instanceof ApiError ? error.message : 'The upload failed.',
      });
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  const toggleDetail = async (id: number) => {
    if (openId === id) {
      setOpenId(null);
      setDetail(null);
      return;
    }
    setOpenId(id);
    setDetail(null);
    setDetailLoading(true);
    try {
      setDetail(await api.getResume(id));
    } catch (error) {
      setMessage({
        kind: 'error',
        text: error instanceof ApiError ? error.message : 'Could not read the analysis.',
      });
      setOpenId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const onDelete = async (resume: ResumeSummary) => {
    const label = resume.candidate_name ?? resume.original_filename;
    if (!window.confirm(`Remove the profile for ${label}? The stored document is deleted too.`))
      return;
    try {
      await api.deleteResume(resume.id);
      setMessage({ kind: 'success', text: `Removed the profile for ${label}.` });
      setOpenId(null);
      setDetail(null);
      await load(resumes.length === 1 && page > 1 ? page - 1 : page);
    } catch (error) {
      setMessage({
        kind: 'error',
        text: error instanceof ApiError ? error.message : 'Could not remove the profile.',
      });
    }
  };

  return (
    <div>
      <PageHeader
        kicker="Career Profile"
        title="The story your resume already tells."
        standfirst="Upload a resume and MatchWise will read it — the skills it names, the experience it describes and the language it uses. This profile is the source of every score in your edition."
        meta={
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-4 text-[11px] uppercase tracking-[0.14em] text-ink/45">
            <span>{pluralize(total, 'profile')} on file</span>
            <span>{profile ? `Currently reading ${profile.original_filename}` : 'No resume read yet'}</span>
          </div>
        }
      />

      <div className="mt-8 space-y-12">
        {message && <Alert kind={message.kind}>{message.text}</Alert>}

        {profile && (
          <section aria-label="Current profile" className="grid gap-8 border-b border-line/60 pb-8 lg:grid-cols-[1fr_1.4fr]">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">Your current profile</p>
              <h2 className="mt-2 font-serif text-3xl leading-tight text-ink">
                {profile.candidate_name ?? 'Unnamed candidate'}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-ink/50">
                {joinMeta([
                  profile.original_filename,
                  `${profile.file_type.toUpperCase()} · ${formatBytes(profile.file_size)}`,
                  STATUS_LABELS[profile.processing_status] ?? profile.processing_status,
                  `added ${formatDateTime(profile.uploaded_at)}`,
                ])}
              </p>
            </div>
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">
                  Skills read from the document
                </p>
                <p className="text-[10px] uppercase tracking-[0.14em] text-ink/35">
                  {pluralize(profile.skills.length, 'skill')}
                </p>
              </div>
              {profile.skills.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {profile.skills.map((skill) => (
                    <Tag key={skill} tone="matched">
                      {skill}
                    </Tag>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm leading-relaxed text-ink/50">
                  No standalone skill list was extracted from this document. Matching still reads
                  skills from the text where it can — see what it recognised in{' '}
                  <Link
                    to="/skills"
                    className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
                  >
                    The Skills Perspective
                  </Link>
                  .
                </p>
              )}
            </div>
          </section>
        )}

        {/* Upload */}
        <section aria-label="Upload a resume">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-3xl leading-tight text-ink">Add a resume</h2>
            <p className="text-[10px] uppercase tracking-[0.16em] text-ink/40">PDF or DOCX · 5 MB maximum</p>
          </div>

          <form onSubmit={onSubmit} className="mt-6 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
            <label
              htmlFor="resume-file"
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={`flex min-h-[190px] cursor-pointer flex-col items-start justify-between border p-6 transition-colors ${
                dragging ? 'border-ink bg-blush/50' : 'border-dashed border-line bg-white hover:bg-blush/20'
              }`}
            >
              <input
                id="resume-file"
                type="file"
                accept={ACCEPTED_EXTENSIONS}
                onChange={(event) => onPickFile(event.target.files?.[0] ?? null)}
                className="sr-only"
              />
              {file ? (
                <>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.18em] text-ink/45">Ready to read</p>
                    <p className="mt-2 font-serif text-2xl leading-snug text-ink">{file.name}</p>
                    <p className="mt-1 text-xs text-ink/50">
                      {formatBytes(file.size)} · click or drop another document to replace it
                    </p>
                  </div>
                  <span className="mt-6 border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink">
                    Choose a different document
                  </span>
                </>
              ) : (
                <>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.18em] text-ink/45">
                      {dragging ? 'Release to upload' : 'Drop your resume here'}
                    </p>
                    <p className="mt-3 max-w-sm font-serif text-3xl leading-tight text-ink">
                      Bring your story into the edition.
                    </p>
                    <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink/55">
                      Or choose a file from your device. Nothing is published — the document is
                      parsed privately into your profile.
                    </p>
                  </div>
                  <span className="mt-6 border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.14em] text-ink">
                    Choose a document
                  </span>
                </>
              )}
            </label>

            <div className="flex flex-col justify-between gap-6">
              <label className="block">
                <span className="text-[10px] uppercase tracking-[0.16em] text-ink/50">
                  Candidate name
                </span>
                <input
                  type="text"
                  value={candidateName}
                  onChange={(event) => setCandidateName(event.target.value)}
                  maxLength={255}
                  placeholder="Optional — used to label the profile"
                  className="mt-1 w-full border-0 border-b border-line bg-transparent px-0 py-2 text-sm text-ink placeholder:text-ink/35 focus:border-ink focus:outline-none"
                />
              </label>

              <div>
                <button
                  type="submit"
                  disabled={uploading || !file}
                  className="bg-ink px-6 py-3 text-[11px] uppercase tracking-[0.16em] text-white transition-colors hover:bg-ink/90 disabled:opacity-40"
                >
                  {uploading ? `Reading ${progress}%` : 'Read my resume'}
                </button>
                {uploading && (
                  <div className="mt-4" aria-hidden="true">
                    <div className="h-px w-full bg-line/60">
                      <div
                        className="h-px bg-ink transition-all"
                        style={{ width: `${Math.max(progress, 4)}%` }}
                      />
                    </div>
                    <p className="mt-2 text-[10px] uppercase tracking-[0.14em] text-ink/40">
                      Extracting text and skills…
                    </p>
                  </div>
                )}
                <p className="mt-4 text-xs leading-relaxed text-ink/45">
                  Text extraction and skill recognition run on upload. Your profile is the only
                  thing matching reads.
                </p>
              </div>
            </div>
          </form>
        </section>

        {/* Profiles */}
        <section aria-label="Profiles on file">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line/60 pb-4">
            <h2 className="font-serif text-3xl leading-tight text-ink">Profiles on file</h2>
            <p className="text-[10px] uppercase tracking-[0.16em] text-ink/40">
              {loading ? 'Reading…' : `${total} total`}
            </p>
          </div>

          {loading ? (
            <div className="mt-2" aria-busy="true">
              {[0, 1, 2].map((row) => (
                <div key={row} className="animate-pulse space-y-3 border-b border-line/40 py-6">
                  <div className="h-6 w-1/3 bg-blush" />
                  <div className="h-2 w-1/2 bg-blush/60" />
                </div>
              ))}
            </div>
          ) : resumes.length === 0 ? (
            <EmptyState
              title="No resume on file"
              description="Add a PDF or DOCX above. The extracted text and skills are stored in MySQL and become the basis of your edition."
            />
          ) : (
            <ul>
              {resumes.map((resume, index) => {
                const open = openId === resume.id;
                return (
                  <li key={resume.id} className="border-b border-line/60">
                    <div className="grid gap-4 py-7 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-6">
                      <span className="hidden pt-1.5 text-[10px] uppercase tracking-[0.18em] text-ink/30 sm:block">
                        {String((page - 1) * PAGE_SIZE + index + 1).padStart(2, '0')}
                      </span>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5">
                          <h3 className="font-serif text-2xl leading-snug text-ink">
                            {resume.candidate_name ?? 'Unnamed candidate'}
                          </h3>
                          <Tag
                            tone={resume.processing_status === 'processed' ? 'matched' : 'preferred'}
                          >
                            {STATUS_LABELS[resume.processing_status] ?? resume.processing_status}
                          </Tag>
                          <Tag tone="preferred">{resume.file_type.toUpperCase()}</Tag>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-ink/55">
                          {joinMeta([
                            resume.original_filename,
                            formatBytes(resume.file_size),
                            `added ${formatDateTime(resume.uploaded_at)}`,
                          ])}
                        </p>
                        <p className="mt-3 line-clamp-2 max-w-2xl text-sm leading-relaxed text-ink/55">
                          {resume.text_preview || 'No text preview is available for this document.'}
                        </p>

                        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] uppercase tracking-[0.12em]">
                          <button
                            type="button"
                            onClick={() => void toggleDetail(resume.id)}
                            className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
                          >
                            {open ? 'Close analysis' : 'Read the analysis'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDelete(resume)}
                            className="text-ink/35 underline decoration-line underline-offset-4 hover:text-ink"
                          >
                            Remove
                          </button>
                        </div>

                        {open && (
                          <div className="rise mt-6 border-t border-line/40 pt-5">
                            {detailLoading || !detail ? (
                              <p className="animate-pulse text-sm text-ink/45">Reading the extracted text…</p>
                            ) : (
                              <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
                                <div>
                                  <p className="text-[10px] uppercase tracking-[0.18em] text-ink/45">
                                    Skills recognised
                                  </p>
                                  {detail.skills.length > 0 ? (
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                      {detail.skills.map((skill) => (
                                        <Tag key={skill} tone="matched">
                                          {skill}
                                        </Tag>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="mt-2 text-sm text-ink/50">
                                      No skills were recognised in this document.
                                    </p>
                                  )}

                                  <p className="mt-6 text-[10px] uppercase tracking-[0.18em] text-ink/45">
                                    Document
                                  </p>
                                  <p className="mt-2 text-xs leading-relaxed text-ink/55">
                                    {joinMeta([
                                      `${detail.extracted_text.length.toLocaleString()} characters extracted`,
                                      detail.processing_status === 'processed'
                                        ? 'ready for matching'
                                        : 'matching may be limited',
                                    ])}
                                  </p>
                                </div>

                                <div>
                                  <p className="text-[10px] uppercase tracking-[0.18em] text-ink/45">
                                    Extracted text
                                  </p>
                                  <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words border-l border-line/50 pl-4 font-sans text-xs leading-[1.8] text-ink/65">
                                    {detail.extracted_text || 'No extractable text in this document.'}
                                  </pre>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="text-right">
                        <p className="text-[10px] uppercase tracking-[0.14em] text-ink/35">
                          Stored document
                        </p>
                        <p className="mt-1 text-xs text-ink/50">{resume.file_type.toUpperCase()}</p>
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
            onPageChange={(next) => void load(next)}
          />
        </section>
      </div>
    </div>
  );
}
