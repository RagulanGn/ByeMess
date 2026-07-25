'use client';

import { useEffect, useRef, useState } from 'react';
import type { ApplyResponse, GraphNode, MoveOp } from '@/lib/types';

type Tab = 'details' | 'cleanup' | 'log';

export type LogLevel = 'info' | 'ok' | 'warn' | 'error';

export type LogEntry = {
  id: number;
  at: number;
  level: LogLevel;
  message: string;
  detail?: string;
  durationMs?: number;
};

export type Logger = (
  level: LogLevel,
  message: string,
  detail?: string,
  durationMs?: number
) => void;

type Props = {
  selected: GraphNode | null;
  moves: MoveOp[];
  root: string;
  accent: string | null;
  logs: LogEntry[];
  onLog: Logger;
  onClearLog: () => void;
  /** What is in flight right now, shown as a live row at the tail of the log. */
  pending: string | null;
  pendingSeconds: number;
  /** Bumped when a run starts, to pull the panel to the log without trapping it. */
  focusLog: number;
};

export default function SidePanel({
  selected,
  moves,
  root,
  accent,
  logs,
  onLog,
  onClearLog,
  pending,
  pendingSeconds,
  focusLog,
}: Props) {
  const [tab, setTab] = useState<Tab>('details');

  useEffect(() => {
    if (focusLog > 0) setTab('log');
  }, [focusLog]);

  return (
    <aside className="flex h-full min-h-0 flex-col border-l border-rule bg-panel">
      <div className="flex shrink-0 border-b border-rule">
        <TabButton active={tab === 'details'} onClick={() => setTab('details')}>
          Details
        </TabButton>
        <TabButton active={tab === 'cleanup'} onClick={() => setTab('cleanup')}>
          Cleanup
          <span className="ml-2 text-ink-3">{moves.length}</span>
        </TabButton>
        <TabButton active={tab === 'log'} onClick={() => setTab('log')}>
          Log
          {pending ? (
            <span className="ml-2 animate-pulse text-amber">&bull;</span>
          ) : (
            logs.length > 0 && <span className="ml-2 text-ink-3">{logs.length}</span>
          )}
        </TabButton>
      </div>

      {tab === 'details' && <Details selected={selected} accent={accent} />}
      {tab === 'cleanup' && <Cleanup moves={moves} root={root} onLog={onLog} />}
      {tab === 'log' && (
        <Log
          logs={logs}
          pending={pending}
          pendingSeconds={pendingSeconds}
          onClear={onClearLog}
        />
      )}
    </aside>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex-1 px-4 py-3 text-[10px] uppercase tracking-[0.2em] transition-colors ${
        active
          ? 'bg-raise text-ink shadow-[inset_0_-1px_0_var(--color-amber)]'
          : 'text-ink-3 hover:text-ink-2'
      }`}
    >
      {children}
    </button>
  );
}

/* -- Details --------------------------------------------------------------- */

function Details({ selected, accent }: { selected: GraphNode | null; accent: string | null }) {
  if (!selected) {
    return (
      <div className="flex flex-1 items-center justify-center px-8">
        <div className="max-w-[240px] text-center">
          <div className="mx-auto mb-5 h-px w-10 bg-rule-2" aria-hidden />
          <p className="text-[11px] leading-relaxed text-ink-3">
            Select a node on the plate to read its cluster, summary, and path.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="border-b border-rule px-5 py-5">
        <div className="flex items-center gap-2">
          <span
            className="size-[7px] shrink-0"
            style={{ background: accent ?? 'var(--color-ink-3)' }}
            aria-hidden
          />
          <span className="text-[10px] uppercase tracking-[0.2em] text-ink-3">
            {selected.cluster}
          </span>
        </div>
        <h2 className="mt-3 text-[15px] leading-snug break-all text-ink">
          {selected.label}
        </h2>
      </div>

      <Field label="Summary">
        <p className="font-sans text-[13px] leading-relaxed text-ink-2">
          {selected.summary}
        </p>
      </Field>

      <Field label="Path">
        <p className="text-[11px] leading-relaxed break-all text-ink-2 select-all">
          {selected.id}
        </p>
      </Field>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-b border-rule px-5 py-5">
      <div className="mb-2.5 text-[9px] uppercase tracking-[0.24em] text-ink-3">
        {label}
      </div>
      {children}
    </div>
  );
}

/* -- Log ------------------------------------------------------------------- */

const LEVEL_COLOR: Record<LogLevel, string> = {
  info: 'var(--color-ink-3)',
  ok: '#6fd3c7',
  warn: 'var(--color-amber)',
  error: 'var(--color-alarm)',
};

/** Sub-second work is reported in ms; anything slower reads better in seconds. */
export function formatDuration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;
}

function clockTime(at: number): string {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function Log({
  logs,
  pending,
  pendingSeconds,
  onClear,
}: {
  logs: LogEntry[];
  pending: string | null;
  pendingSeconds: number;
  onClear: () => void;
}) {
  const tail = useRef<HTMLDivElement>(null);

  // Follow the tail as work streams in — the interesting line is always the last.
  useEffect(() => {
    tail.current?.scrollIntoView({ block: 'end' });
  }, [logs.length, pending]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between border-b border-rule px-5 py-2.5">
        <span className="text-[9px] uppercase tracking-[0.24em] text-ink-3">
          Activity
        </span>
        <button
          type="button"
          onClick={onClear}
          disabled={logs.length === 0}
          className="text-[9px] uppercase tracking-[0.24em] text-ink-3 transition-colors hover:text-ink disabled:opacity-30 disabled:hover:text-ink-3"
        >
          Clear
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {logs.length === 0 && !pending ? (
          <div className="px-5 py-8 text-[11px] leading-relaxed text-ink-3">
            Nothing yet. Scan a directory, or load the demo, to see each request
            and how long it took.
          </div>
        ) : (
          <>
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="flex gap-3 border-b border-rule/60 px-5 py-2.5"
              >
                <span
                  className="mt-[5px] size-[5px] shrink-0"
                  style={{ background: LEVEL_COLOR[entry.level] }}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="shrink-0 text-[10px] text-ink-3 tabular-nums">
                      {clockTime(entry.at)}
                    </span>
                    <span className="min-w-0 flex-1 text-[11px] leading-relaxed break-words text-ink">
                      {entry.message}
                    </span>
                    {entry.durationMs !== undefined && (
                      <span className="shrink-0 text-[10px] text-ink-3 tabular-nums">
                        {formatDuration(entry.durationMs)}
                      </span>
                    )}
                  </div>
                  {entry.detail && (
                    <div className="mt-1 text-[10px] leading-relaxed break-words text-ink-3">
                      {entry.detail}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {pending && (
              <div className="flex gap-3 px-5 py-2.5">
                <span
                  className="mt-[5px] size-[5px] shrink-0 animate-pulse"
                  style={{ background: 'var(--color-amber)' }}
                  aria-hidden
                />
                <div className="flex min-w-0 flex-1 items-baseline gap-2">
                  <span className="min-w-0 flex-1 text-[11px] leading-relaxed text-ink-2">
                    {pending}
                  </span>
                  <span className="shrink-0 text-[10px] text-amber tabular-nums">
                    {pendingSeconds}s
                  </span>
                </div>
              </div>
            )}
          </>
        )}
        <div ref={tail} />
      </div>
    </div>
  );
}

/* -- Cleanup --------------------------------------------------------------- */

function Cleanup({
  moves,
  root,
  onLog,
}: {
  moves: MoveOp[];
  root: string;
  onLog: Logger;
}) {
  const [busy, setBusy] = useState<'preview' | 'apply' | null>(null);
  const [outcome, setOutcome] = useState<{ dryRun: boolean; data: ApplyResponse } | null>(
    null
  );

  async function send(dryRun: boolean) {
    if (!dryRun) {
      const ok = window.confirm(
        `Apply ${moves.length} ${moves.length === 1 ? 'move' : 'moves'} to disk?\n\n` +
          'Files will be moved on the filesystem. This is not a preview.'
      );
      if (!ok) {
        onLog('info', 'Apply cancelled at the confirmation prompt');
        return;
      }
    }

    setBusy(dryRun ? 'preview' : 'apply');
    setOutcome(null);

    const label = dryRun ? 'Preview' : 'Apply';
    onLog(
      'info',
      'POST /api/apply',
      `${label.toLowerCase()} · ${moves.length} moves · root ${root}`
    );
    const t0 = Date.now();

    try {
      const res = await fetch('/api/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ root, moves, dryRun }),
      });

      const body: unknown = await res.json().catch(() => null);
      const record = (body ?? {}) as Record<string, unknown>;

      if (!res.ok) {
        const reason =
          typeof record.error === 'string'
            ? record.error
            : `/api/apply responded ${res.status}`;
        onLog('error', `${label} failed`, reason, Date.now() - t0);
        setOutcome({ dryRun, data: { applied: 0, errors: [reason] } });
        return;
      }

      const data: ApplyResponse = {
        applied: typeof record.applied === 'number' ? record.applied : 0,
        errors: Array.isArray(record.errors) ? record.errors.map(String) : [],
      };
      onLog(
        data.errors.length > 0 ? 'warn' : 'ok',
        `${label} ${dryRun ? 'complete' : 'applied'}`,
        `${data.applied} ${dryRun ? 'would move' : 'moved'} · ${data.errors.length} errors`,
        Date.now() - t0
      );
      setOutcome({ dryRun, data });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Could not reach /api/apply';
      onLog('error', `${label} failed`, reason, Date.now() - t0);
      setOutcome({ dryRun, data: { applied: 0, errors: [reason] } });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto">
        {moves.length === 0 ? (
          <div className="px-5 py-8 text-[11px] leading-relaxed text-ink-3">
            No moves proposed for this scan.
          </div>
        ) : (
          moves.map((move, i) => (
            <article key={`${move.from}->${move.to}#${i}`} className="border-b border-rule px-5 py-4">
              <div className="text-[11px] leading-relaxed break-all text-ink-2">
                {move.from}
              </div>
              <div className="my-1.5 flex items-center gap-2">
                <span className="text-amber" aria-hidden>
                  &rarr;
                </span>
                <span className="h-px flex-1 bg-rule" aria-hidden />
              </div>
              <div className="text-[11px] leading-relaxed break-all text-ink">
                {move.to}
              </div>
              <p className="mt-2.5 font-sans text-[12px] leading-relaxed text-ink-3">
                {move.reason}
              </p>
            </article>
          ))
        )}
      </div>

      {outcome && (
        <div className="shrink-0 border-t border-rule px-5 py-4">
          <div className="mb-2 text-[9px] uppercase tracking-[0.24em] text-ink-3">
            {outcome.dryRun ? 'Preview result' : 'Apply result'}
          </div>
          <div className="text-[12px] text-ink">
            <span className="text-amber">{outcome.data.applied}</span>{' '}
            {outcome.dryRun ? 'would move' : 'moved'}
            {outcome.data.errors.length > 0 && (
              <span className="text-ink-3">
                {' '}
                &middot; {outcome.data.errors.length} failed
              </span>
            )}
          </div>
          {outcome.data.errors.length > 0 && (
            <ul className="mt-2.5 space-y-1.5">
              {outcome.data.errors.map((err, i) => (
                <li key={i} className="text-[11px] leading-relaxed break-all text-alarm">
                  {err}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="grid shrink-0 grid-cols-2 gap-px border-t border-rule bg-rule">
        <button
          type="button"
          onClick={() => send(true)}
          disabled={busy !== null || moves.length === 0}
          className="bg-panel px-4 py-3.5 text-[10px] uppercase tracking-[0.2em] text-ink-2 transition-colors hover:bg-raise hover:text-ink disabled:cursor-not-allowed disabled:text-ink-3 disabled:hover:bg-panel"
        >
          {busy === 'preview' ? 'Previewing' : 'Preview'}
        </button>
        <button
          type="button"
          onClick={() => send(false)}
          disabled={busy !== null || moves.length === 0}
          className="bg-amber px-4 py-3.5 text-[10px] uppercase tracking-[0.2em] text-[#12100a] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
        >
          {busy === 'apply' ? 'Applying' : 'Apply'}
        </button>
      </div>
    </div>
  );
}
