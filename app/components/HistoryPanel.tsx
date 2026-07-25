'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { ChevronIcon, FolderIcon } from './icons';
import { RISK_LABEL, type Run } from '../types';

function Pill({
  children,
  tone = 'plain',
}: {
  children: React.ReactNode;
  tone?: 'plain' | 'leaf' | 'flag';
}) {
  const tones = {
    plain: 'border-line bg-shell text-ink-mid',
    leaf: 'border-transparent bg-leaf text-leaf-ink',
    flag: 'border-transparent bg-flag-bg text-flag',
  } as const;
  return (
    <span className={`rounded-full border px-2.5 py-1 text-[11.5px] ${tones[tone]}`}>{children}</span>
  );
}

const formatDuration = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

function RunCard({ run }: { run: Run }) {
  // Replié par défaut : l'historique doit rester lisible d'un coup d'œil.
  const [open, setOpen] = useState(false);
  const review = run.items.filter((i) => i.dest === '_FOR_REVIEW').length;
  const folders = new Set(run.items.map((i) => i.dest)).size;

  return (
    <div className="rounded-card border border-line bg-shell p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-medium leading-snug tracking-tight">
          {run.fileCount} files sorted
        </h3>
        <span className="shrink-0 font-mono text-[11px] text-ink-soft">{formatTime(run.at)}</span>
      </div>

      <p className="mt-2 text-[12.5px] leading-relaxed text-ink-mid">
        {run.folderLabel} — {folders} folders
        {run.riskCount > 0 && `, ${run.riskCount} isolated`}
        {review > 0 && `, ${review} to review`}.
      </p>

      <div className="mt-3.5 flex flex-wrap gap-1.5">
        <Pill>{formatDuration(run.durationMs)}</Pill>
        {run.riskCount > 0 && <Pill tone="flag">{run.riskCount} risks</Pill>}
        <Pill tone="leaf">0 deletions</Pill>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-line pt-3.5">
        <span className="font-mono text-[11.5px] text-ink-soft">({run.fileCount}) moves</span>
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1 text-[12.5px] text-ink-mid transition-colors hover:text-ink"
        >
          {open ? 'Hide' : 'Details'}
          <ChevronIcon className={`size-3.5 transition-transform ${open ? 'rotate-90' : ''}`} />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <ul className="tidy-scroll mt-3.5 max-h-[240px] space-y-2 overflow-y-auto pr-1">
              {run.items.map((item) => (
                <li key={item.file} className="rounded-lg bg-card px-3 py-2">
                  <div className="flex items-baseline gap-2">
                    <span className="truncate text-[12px]">{item.file}</span>
                    <span className="ml-auto shrink-0 font-mono text-[10.5px] text-ink-soft">
                      {item.dest}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-ink-soft">
                    {item.risk ? `${RISK_LABEL[item.risk]} — ` : ''}
                    {item.reason}
                  </p>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function HistoryPanel({ runs }: { runs: Run[] }) {
  return (
    <section className="flex min-h-0 flex-col">
      <header className="mb-3 flex shrink-0 items-center gap-2 px-1">
        <h2 className="text-[13px] uppercase tracking-wide text-ink-soft">History</h2>
      </header>

      {runs.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-card border border-dashed border-line bg-card px-6 text-center">
          <FolderIcon className="size-5 text-ink-soft" />
          <p className="mt-3 text-[13px] text-ink-mid">No cleanup yet.</p>
          <p className="mt-1 max-w-[30ch] text-[12px] leading-relaxed text-ink-soft">
            Every run is recorded here, with the reason behind each move.
          </p>
        </div>
      ) : (
        <div className="tidy-scroll min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
          {runs.map((run) => (
            <RunCard key={run.id} run={run} />
          ))}
        </div>
      )}
    </section>
  );
}
