import { useEffect } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';

import ConnectionStatus from './components/ConnectionStatus';
import SiteHeader from './components/SiteHeader';
import Dashboard from './pages/Dashboard';
import Jobs from './pages/Jobs';
import LiveJobs from './pages/LiveJobs';
import MatchStory from './pages/MatchStory';
import Resumes from './pages/Resumes';
import ResumeMatching from './pages/ResumeMatching';
import Skills from './pages/Skills';

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return null;
}

const FOOTER_LINKS = [
  { to: '/', label: 'The Edition' },
  { to: '/jobs', label: 'Job Journal' },
  { to: '/live-jobs', label: 'Live Desk' },
  { to: '/resume-matching', label: 'Match Analysis' },
  { to: '/skills', label: 'Skills' },
  { to: '/resumes', label: 'Career Profile' },
];

export default function App() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <ScrollToTop />
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-14">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/jobs" element={<Jobs />} />
          <Route path="/live-jobs" element={<LiveJobs />} />
          <Route path="/resumes" element={<Resumes />} />
          <Route path="/resume-matching" element={<ResumeMatching />} />
          <Route path="/skills" element={<Skills />} />
          <Route path="/match/:matchId" element={<MatchStory />} />
          <Route
            path="*"
            element={
              <div className="py-16">
                <p className="text-[10px] uppercase tracking-[0.2em] text-ink/45">Page not found</p>
                <h1 className="mt-4 font-serif text-5xl leading-tight text-ink">
                  This page is not part of the edition.
                </h1>
                <Link
                  to="/"
                  className="mt-8 inline-block border-b border-line pb-0.5 text-xs uppercase tracking-[0.16em] text-ink hover:border-ink"
                >
                  Return to the front page
                </Link>
              </div>
            }
          />
        </Routes>
      </main>

      <footer className="mt-10 border-t border-line/60 bg-white">
        <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8">
          <div className="grid gap-8 sm:grid-cols-[1.4fr_1fr_1fr]">
            <div>
              <p className="font-serif text-xl text-ink">MatchWise</p>
              <p className="mt-2 max-w-sm text-xs leading-relaxed text-ink/50">
                A job edition composed from your resume, the roles that fit it and the distance
                between the two.
              </p>
            </div>
            <nav aria-label="Footer" className="flex flex-col gap-2">
              {FOOTER_LINKS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="text-[11px] uppercase tracking-[0.14em] text-ink/55 transition-colors hover:text-ink"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="text-xs leading-relaxed text-ink/50 sm:text-right">
              <ConnectionStatus />
              <p className="mt-3">
                Scores, skills and suggestions are produced by the matching engine — never invented
                for the page.
              </p>
            </div>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-line/40 pt-4 text-[10px] uppercase tracking-[0.16em] text-ink/35">
            <span>MatchWise · Expandable job and resume matching</span>
            <span>Made to be read</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
