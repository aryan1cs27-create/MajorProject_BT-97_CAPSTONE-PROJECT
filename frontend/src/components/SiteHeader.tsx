import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

import ConnectionStatus from './ConnectionStatus';
import { formatLongDate } from '../lib/format';

const NAV_ITEMS = [
  { to: '/', label: 'The Edition', hint: 'Your personalised front page' },
  { to: '/jobs', label: 'Job Journal', hint: 'Every opportunity, considered' },
  { to: '/live-jobs', label: 'The Live Desk', hint: 'Fresh listings & imports' },
  { to: '/resume-matching', label: 'Match Analysis', hint: 'Your ranked fit' },
  { to: '/skills', label: 'Skills', hint: 'What the work asks for' },
  { to: '/resumes', label: 'Career Profile', hint: 'Resume, skills & analysis' },
];

const COMPACT_LINKS = [
  { to: '/', label: 'Edition' },
  { to: '/jobs', label: 'Journal' },
  { to: '/resume-matching', label: 'Analysis' },
  { to: '/skills', label: 'Skills' },
];

export default function SiteHeader() {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open]);

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `text-[11px] uppercase tracking-[0.16em] transition-colors ${
      isActive ? 'text-ink' : 'text-ink/50 hover:text-ink'
    }`;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line/60 bg-white">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-5 px-5 py-4 sm:px-8">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open the MatchWise menu"
            aria-expanded={open}
            className="group -ml-1 flex h-8 w-8 flex-col items-start justify-center gap-[5px] px-1"
          >
            <span className="h-px w-5 bg-ink transition-all group-hover:w-6" />
            <span className="h-px w-3.5 bg-ink transition-all group-hover:w-6" />
          </button>

          <Link to="/" className="flex items-baseline gap-2.5">
            <span className="font-serif text-[22px] leading-none tracking-[-0.01em] text-ink">
              MatchWise
            </span>
            <span className="hidden text-[9px] uppercase tracking-[0.22em] text-ink/45 sm:inline">
              Career Edition
            </span>
          </Link>

          <nav aria-label="Primary" className="ml-4 hidden items-center gap-6 md:flex">
            {COMPACT_LINKS.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} className={navClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-5">
            <div className="hidden sm:block">
              <ConnectionStatus />
            </div>
            <Link
              to="/resumes"
              className="border-b border-line pb-0.5 text-[11px] uppercase tracking-[0.16em] text-ink transition-colors hover:border-ink"
            >
              Profile
            </Link>
          </div>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-white">
          <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col px-5 py-4 sm:px-8">
            <div className="flex items-center justify-between">
              <span className="font-serif text-[22px] text-ink">MatchWise</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close the MatchWise menu"
                className="text-[11px] uppercase tracking-[0.18em] text-ink/60 transition-colors hover:text-ink"
              >
                Close
              </button>
            </div>

            <div className="rise grid flex-1 gap-12 py-12 lg:grid-cols-[1.6fr_1fr] lg:py-20">
              <nav aria-label="Menu" className="flex flex-col">
                {NAV_ITEMS.map((item, index) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="group flex items-baseline gap-5 border-b border-line/50 py-5 first:border-t first:border-line/50"
                  >
                    <span className="w-7 shrink-0 text-[10px] tracking-[0.18em] text-ink/40">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="flex-1">
                      <span className="block font-serif text-3xl leading-tight text-ink transition-transform duration-200 group-hover:translate-x-1 sm:text-4xl">
                        {item.label}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-ink/50">
                        {item.hint}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-ink/30 transition-all group-hover:translate-x-1 group-hover:text-ink"
                    >
                      →
                    </span>
                  </Link>
                ))}
              </nav>

              <aside className="max-w-xs text-sm leading-relaxed text-ink/60">
                <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">
                  About this edition
                </p>
                <p className="mt-4">
                  MatchWise reads your resume — its skills, experience and language — and composes
                  a considered view of the jobs that fit it.
                </p>
                <p className="mt-4 text-xs text-ink/45">{formatLongDate()}</p>
                <div className="mt-6 border-t border-line/60 pt-4">
                  <ConnectionStatus />
                </div>
              </aside>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
