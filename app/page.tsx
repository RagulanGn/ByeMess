'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { SegmentedControl } from './components/SegmentedControl';
import { RunPanel } from './components/RunPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { BrainTab } from './components/BrainTab';
import type { Decision, FsEntry, Run, RunItem } from './types';

type Tab = 'tidy' | 'brain';

const HISTORY_KEY = 'tidy.runs.v1';

/**
 * Hauteur fixe et commune aux deux onglets : sans elle, la boîte change de
 * taille au moindre changement d'onglet, ce qui saute aux yeux en démo.
 */
const CONTENT_HEIGHT = 'h-[560px]';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const basename = (p: string) => p.split('/').filter(Boolean).pop() ?? '';

export default function Page() {
  const [tab, setTab] = useState<Tab>('tidy');
  const [root, setRoot] = useState<string | null>(null);
  const [folderName, setFolderName] = useState('');
  const [rootFileCount, setRootFileCount] = useState(0);
  const [isDemo, setIsDemo] = useState(true);
  const [skipped, setSkipped] = useState(0);

  const [items, setItems] = useState<RunItem[]>([]);
  const [total, setTotal] = useState(0);
  const [runs, setRuns] = useState<Run[]>([]);
  const [phase, setPhase] = useState<'empty' | 'idle' | 'running' | 'done'>('idle');
  const [busy, setBusy] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [error, setError] = useState<string | null>(null);

  const speedRef = useRef(speed);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  const refreshFiles = useCallback(async (target?: string | null) => {
    const qs = target ? `?root=${encodeURIComponent(target)}` : '';
    const res = await fetch(`/api/files${qs}`).then((r) => r.json());
    if (!res.ok) throw new Error(res.error ?? 'Could not read that folder');

    const entries: FsEntry[] = res.entries ?? [];
    const atRoot = entries.filter((e) => !e.isDir && e.parent === '').length;
    setRoot(res.root);
    setFolderName(basename(res.displayPath ?? res.root ?? ''));
    setIsDemo(Boolean(res.isDemo));
    setRootFileCount(atRoot);
    return atRoot;
  }, []);

  const resetDemo = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/reset', { method: 'POST' }).then((r) => r.json());
      if (!res.ok) throw new Error(res.error ?? 'Reset failed');
      setItems([]);
      setTotal(0);
      const n = await refreshFiles(res.root);
      setPhase(n === 0 ? 'empty' : 'idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [refreshFiles]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      let stored: Run[] = [];
      try {
        const raw = localStorage.getItem(HISTORY_KEY);
        if (raw) stored = JSON.parse(raw) as Run[];
      } catch {
        /* historique corrompu : on repart d'une liste vide, sans casser la démo */
      }

      try {
        const n = await refreshFiles();
        if (cancelled) return;
        setRuns(stored);
        setPhase(n === 0 ? 'empty' : 'idle');
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshFiles]);

  /**
   * Le bouton de réinitialisation a été retiré de l'interface, mais la démo
   * doit rester rejouable entre deux passages sur scène : ⌥⇧R réarme le
   * dossier de démonstration sans rien afficher.
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === 'KeyR') {
        e.preventDefault();
        void resetDemo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [resetDemo]);

  const persist = (next: Run[]) => {
    setRuns(next);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next.slice(0, 12)));
    } catch {
      /* quota plein : l'historique en mémoire suffit pour la démo */
    }
  };

  const handlePick = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/pick', { method: 'POST' }).then((r) => r.json());
      if (res.cancelled) return;
      if (!res.ok) throw new Error(res.error ?? 'Could not open the folder picker');

      setItems([]);
      setTotal(0);
      const n = await refreshFiles(res.root);
      setPhase(n === 0 ? 'empty' : 'idle');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReveal = async () => {
    try {
      await fetch('/api/reveal', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ root }),
      });
    } catch {
      /* le Finder ne s'ouvre pas : sans conséquence pour la démo */
    }
  };

  const handleRun = async () => {
    setBusy(true);
    setError(null);
    setPhase('running');
    setItems([]);

    const startedAt = Date.now();
    try {
      const qs = root ? `?root=${encodeURIComponent(root)}` : '';
      const plan = await fetch(`/api/plan${qs}`).then((r) => r.json());
      if (!plan.ok) throw new Error(plan.error ?? 'No plan available');

      setSkipped(plan.skipped ?? 0);
      const decisions: Decision[] = plan.decisions;
      setTotal(decisions.length);

      if (decisions.length === 0) {
        setPhase('idle');
        setError('No pre-written decision matches the files in this folder — nothing was moved.');
        return;
      }

      let collected: RunItem[] = [];

      for (const decision of decisions) {
        collected = [...collected, { ...decision, status: 'thinking' }];
        setItems(collected);

        await sleep(decision.thinkMs / speedRef.current);

        const moved = await fetch('/api/move', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ root, file: decision.file, dest: decision.dest }),
        }).then((r) => r.json());

        collected = collected.map((it) =>
          it.file === decision.file
            ? {
                ...it,
                status: moved.ok ? ('moved' as const) : ('failed' as const),
                to: moved.to,
                error: moved.error,
              }
            : it,
        );
        setItems(collected);
      }

      const succeeded = collected.filter((i) => i.status === 'moved');
      if (succeeded.length > 0) {
        persist([
          {
            id: `${startedAt}`,
            at: new Date(startedAt).toISOString(),
            folderLabel: folderName,
            fileCount: succeeded.length,
            riskCount: succeeded.filter((i) => i.risk === 'security' || i.risk === 'sensitive')
              .length,
            durationMs: Date.now() - startedAt,
            items: succeeded,
          },
          ...runs,
        ]);
      }

      await refreshFiles(root);
      setPhase('done');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase('idle');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      className="flex min-h-screen items-center justify-center bg-cover bg-center bg-no-repeat px-4 py-8 sm:px-6"
      style={{ backgroundImage: "url('/bg.jpg')" }}
    >
      <div className="w-full max-w-[1120px] rounded-shell bg-shell p-5 shadow-[0_24px_70px_-18px_rgba(0,0,0,0.35)] sm:p-7">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-[20px] font-medium leading-none tracking-tight">Clean Memory</h1>
            <p className="mt-1.5 text-[13px] text-ink-soft">
              Organized company knowledge without the hassle
            </p>
          </div>
          <SegmentedControl<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { value: 'tidy', label: 'Cleanup' },
              { value: 'brain', label: 'Company knowledge' },
            ]}
          />
        </header>

        {error && (
          <p className="mt-5 rounded-xl bg-flag-bg px-4 py-3 text-[12.5px] text-flag">{error}</p>
        )}

        <div className={`mt-6 ${CONTENT_HEIGHT}`}>
          {tab === 'tidy' ? (
            <div className="grid h-full gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
              <HistoryPanel runs={runs} />
              <RunPanel
                phase={phase}
                total={total}
                items={items}
                speed={speed}
                onSpeedChange={setSpeed}
                onRun={handleRun}
                onPick={handlePick}
                onReveal={handleReveal}
                onReset={resetDemo}
                busy={busy}
                folderName={folderName}
                rootFileCount={rootFileCount}
                isDemo={isDemo}
                skipped={skipped}
              />
            </div>
          ) : (
            <BrainTab />
          )}
        </div>
      </div>
    </main>
  );
}
