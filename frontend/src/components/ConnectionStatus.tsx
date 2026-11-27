import { useEffect, useState } from 'react';

import { api } from '../services/api';

type Status = 'checking' | 'online' | 'offline';

const POLL_INTERVAL_MS = 15_000;

const LABELS: Record<Status, { dot: string; label: string; title: string }> = {
  checking: {
    dot: 'bg-line',
    label: 'Connecting',
    title: 'Checking backend availability',
  },
  online: {
    dot: 'bg-sage',
    label: 'Live',
    title: 'FastAPI backend is reachable',
  },
  offline: {
    dot: 'bg-ink/40',
    label: 'Offline',
    title: 'FastAPI backend is not reachable — start it with: uvicorn app.main:app --reload',
  },
};

/** Polls `GET /api/health`; shown as a small editorial status line. */
export default function ConnectionStatus({ withLabel = true }: { withLabel?: boolean }) {
  const [status, setStatus] = useState<Status>('checking');

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      try {
        await api.getHealth();
        if (!cancelled) setStatus('online');
      } catch {
        if (!cancelled) setStatus('offline');
      }
    };

    void check();
    const id = window.setInterval(check, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const style = LABELS[status];

  return (
    <span
      role="status"
      title={style.title}
      className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-ink/50"
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {withLabel ? style.label : <span className="sr-only">{style.label}</span>}
    </span>
  );
}
