'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { CheckIcon, FolderIcon, ShieldIcon } from './icons';
import type { RunItem } from '../types';

type Props = {
  phase: 'empty' | 'idle' | 'running' | 'done';
  total: number;
  items: RunItem[];
  speed: number;
  onSpeedChange: (s: number) => void;
  onRun: () => void;
  onPick: () => void;
  onReveal: () => void;
  onReset: () => void;
  busy: boolean;
  folderName: string;
  rootFileCount: number;
  isDemo: boolean;
  skipped: number;
};

const SPEEDS = [1, 2, 4];

/** Bandeau visuel commun aux états au repos et terminé. */
function Accent({ className = '' }: { className?: string }) {
  return (
    <div
      className={`h-32 w-full shrink-0 rounded-xl bg-cover bg-center ${className}`}
      style={{ backgroundImage: "url('/accent.jpg')" }}
      aria-hidden
    />
  );
}

function SpeedPills({ speed, onChange }: { speed: number; onChange: (s: number) => void }) {
  return (
    <div className="flex items-center justify-center gap-1">
      {SPEEDS.map((s) => (
        <button
          key={s}
          onClick={() => onChange(s)}
          className={`rounded-full px-2.5 py-1 font-mono text-[11px] transition-colors ${
            speed === s ? 'bg-card-2 text-ink' : 'text-ink-soft hover:text-ink'
          }`}
        >
          ×{s}
        </button>
      ))}
    </div>
  );
}

export function RunPanel({
  phase,
  total,
  items,
  speed,
  onSpeedChange,
  onRun,
  onPick,
  onReveal,
  onReset,
  busy,
  folderName,
  rootFileCount,
  isDemo,
  skipped,
}: Props) {
  const listRef = useRef<HTMLUListElement>(null);
  const moved = items.filter((i) => i.status === 'moved').length;
  const risks = items.filter((i) => i.risk === 'security' || i.risk === 'sensitive').length;

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items.length, moved]);

  const body = () => {
    /* ---------- Done ---------- */
    if (phase === 'done') {
      return (
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className="flex w-full flex-col items-center"
          >
            <h2 className="font-display text-[40px] leading-none tracking-tight">
              All <em className="italic">clean.</em>
            </h2>
            <p className="mt-4 text-[14px] text-ink-mid">
              {moved} files moved{risks > 0 && `, ${risks} isolated`}.
            </p>

            <button
              onClick={onReveal}
              className="mt-7 rounded-full bg-ink px-6 py-2.5 text-[13.5px] font-medium text-white transition-transform hover:-translate-y-px"
            >
              Open the folder
            </button>

            <button
              onClick={onPick}
              className="mt-4 text-[13px] text-ink-mid underline decoration-line underline-offset-4 transition-colors hover:text-ink"
            >
              Clean another folder
            </button>
          </motion.div>
        </div>
      );
    }

    /* ---------- Running ---------- */
    if (phase === 'running') {
      return (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-end justify-between">
            <p className="text-[13px] text-ink-mid">Sorting {folderName}</p>
            <div className="font-mono text-[24px] leading-none tabular-nums">
              {moved}
              <span className="text-ink-faint">/{total || items.length}</span>
            </div>
          </div>

          <div className="mt-3 h-px w-full shrink-0 overflow-hidden bg-line">
            <motion.div
              className="h-full bg-ink"
              animate={{ width: `${total ? (moved / total) * 100 : 0}%` }}
              transition={{ ease: 'easeOut', duration: 0.3 }}
            />
          </div>

          <ul ref={listRef} className="tidy-scroll mt-1 min-h-0 flex-1 overflow-y-auto pr-1">
            <AnimatePresence initial={false}>
              {items.map((item) => (
                <motion.li
                  key={item.file}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.2 }}
                  className="border-b border-line py-2.5 last:border-0"
                >
                  <div className="flex items-baseline gap-2">
                    {item.status === 'moved' ? (
                      <CheckIcon className="mt-1 size-3 shrink-0 text-leaf-ink" />
                    ) : (
                      <motion.span
                        animate={{ opacity: [0.3, 1, 0.3] }}
                        transition={{ duration: 1, repeat: Infinity }}
                        className="mt-1.5 size-2 shrink-0 rounded-full bg-amber"
                      />
                    )}
                    <span className="truncate text-[12.5px]">{item.file}</span>
                    {item.status === 'moved' && (
                      <span className="ml-auto shrink-0 font-mono text-[10.5px] text-ink-soft">
                        {item.dest}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 pl-5 text-[11.5px] leading-snug text-ink-soft">
                    {item.status === 'thinking' ? 'Analysing…' : item.reason}
                  </p>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>

          <div className="mt-3 shrink-0 border-t border-line pt-3">
            <SpeedPills speed={speed} onChange={onSpeedChange} />
          </div>
        </div>
      );
    }

    /* ---------- Idle ---------- */
    const nothingToDo = rootFileCount === 0;

    /**
     * Cul-de-sac : une fois le dossier de démo rangé, il n'y a plus rien à
     * trier et l'écran normal ne propose aucune issue. Le bouton de
     * réinitialisation, absent partout ailleurs, apparaît ici seulement.
     */
    if (nothingToDo && isDemo) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <p className="text-[14px] text-ink-mid">This folder is already sorted.</p>
          <p className="mt-1.5 max-w-[34ch] text-[12.5px] leading-relaxed text-ink-soft">
            All 36 files are filed away. Refill the demo folder to run it again.
          </p>

          <button
            onClick={onReset}
            disabled={busy}
            className="mt-6 rounded-full bg-ink px-6 py-2.5 text-[13.5px] font-medium text-white transition-transform hover:-translate-y-px disabled:translate-y-0 disabled:opacity-30"
          >
            Refill the demo folder
          </button>

          <button
            onClick={onPick}
            disabled={busy}
            className="mt-4 text-[13px] text-ink-mid underline decoration-line underline-offset-4 transition-colors hover:text-ink"
          >
            Choose another folder
          </button>
        </div>
      );
    }

    return (
      <div className="flex flex-1 flex-col justify-center px-2">
        <button
          onClick={onPick}
          disabled={busy}
          className="group w-full rounded-xl border border-line bg-card p-4 text-left transition-colors hover:border-line-strong disabled:opacity-50"
        >
          <div className="flex items-center gap-2.5">
            <FolderIcon className="size-4 text-ink-soft" />
            <span className="truncate text-[14px]">{folderName || 'Choose a folder'}</span>
            <span className="ml-auto shrink-0 font-mono text-[12px] tabular-nums text-ink-soft">
              {rootFileCount} files
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-ink-soft group-hover:text-ink-mid">
            Click to pick another folder on your Mac
          </div>
        </button>

        {nothingToDo && (
          <p className="mt-3 text-[12px] leading-relaxed text-ink-mid">
            Nothing to sort at the root of this folder.
          </p>
        )}

        {!isDemo && !nothingToDo && (
          <p className="mt-3 flex items-start gap-2 rounded-lg bg-card-2 px-3 py-2.5 text-[11.5px] leading-relaxed text-ink-mid">
            <ShieldIcon className="mt-px size-3.5 shrink-0" />
            <span>
              Outside the demo folder: decisions are pre-written per file name, so{' '}
              {skipped > 0 ? `${skipped} files will be left untouched` : 'nothing will be moved'}.
            </span>
          </p>
        )}

        <div className="mt-6 flex justify-center">
          <button
            onClick={onRun}
            disabled={busy || nothingToDo}
            className="rounded-full bg-ink px-7 py-2.5 text-[13.5px] font-medium text-white transition-transform hover:-translate-y-px disabled:translate-y-0 disabled:opacity-30"
          >
            Start cleanup
          </button>
        </div>

        <div className="mt-4">
          <SpeedPills speed={speed} onChange={onSpeedChange} />
        </div>
      </div>
    );
  };

  return (
    <section className="flex min-h-0 flex-col">
      <header className="mb-3 flex shrink-0 items-center gap-2 px-1">
        <h2 className="text-[13px] uppercase tracking-wide text-ink-soft">Cleanup</h2>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 rounded-card border border-line bg-shell p-5">
        {phase !== 'running' && <Accent />}
        {body()}
      </div>
    </section>
  );
}
