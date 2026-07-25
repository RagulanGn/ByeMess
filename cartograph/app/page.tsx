'use client';

import { useEffect, useMemo, useState } from 'react';
import type { AnalysisResult, ScannedFile } from '@/lib/types';
import { DEMO, DEMO_ROOT } from '@/lib/demo';
import GraphView, { clusterOrder, colorForCluster } from '@/components/GraphView';
import SidePanel from '@/components/SidePanel';

type Status = 'idle' | 'scanning' | 'analyzing' | 'results' | 'error';

const STAGE_LABEL: Record<Status, string> = {
  idle: 'Demo dataset',
  scanning: 'Scanning filesystem',
  analyzing: 'Analyzing clusters',
  results: 'Analysis complete',
  error: 'Failed',
};

export default function Page() {
  const [root, setRoot] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  // Seeded with DEMO so the plate is never empty, including on first paint.
  const [result, setResult] = useState<AnalysisResult>(DEMO);
  const [origin, setOrigin] = useState('demo');
  // The root the current result was produced from. /api/apply validates every
  // move against it, so it has to travel with the result, not with the input.
  const [resultRoot, setResultRoot] = useState(DEMO_ROOT);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const busy = status === 'scanning' || status === 'analyzing';

  // Prefill the root from the host, but an unreachable route is not an error —
  // the field just stays empty and the demo still works.
  useEffect(() => {
    let live = true;
    fetch('/api/home')
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!live || !body) return;
        const home = body.home ?? body.path ?? body.root;
        if (typeof home === 'string' && home) setRoot(home);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  // Analysis is slow enough (30s+) that a static label reads as a hang.
  useEffect(() => {
    if (!busy) return;
    setElapsed(0);
    const started = Date.now();
    const id = setInterval(
      () => setElapsed(Math.floor((Date.now() - started) / 1000)),
      1000
    );
    return () => clearInterval(id);
  }, [busy, status]);

  const order = useMemo(() => clusterOrder(result.nodes), [result.nodes]);
  const selected = useMemo(
    () => result.nodes.find((n) => n.id === selectedId) ?? null,
    [result.nodes, selectedId]
  );

  function loadDemo() {
    setResult(DEMO);
    setOrigin('demo');
    setResultRoot(DEMO_ROOT);
    setSelectedId(null);
    setError(null);
    setStatus('results');
  }

  async function runScan() {
    const target = root.trim();
    if (!target) {
      setError('Enter an absolute path to scan.');
      setStatus('error');
      return;
    }

    setError(null);
    setSelectedId(null);

    try {
      setStatus('scanning');
      const scan = await postJson<{ files?: ScannedFile[]; error?: string }>(
        '/api/scan',
        { rootPath: target }
      );
      if (scan.error) throw new Error(scan.error);
      if (!Array.isArray(scan.files)) throw new Error('/api/scan returned no file list.');
      if (scan.files.length === 0) throw new Error(`No readable files under ${target}.`);

      setStatus('analyzing');
      const analysis = await postJson<Partial<AnalysisResult> & { error?: string }>(
        '/api/analyze',
        { files: scan.files }
      );
      if (analysis.error) throw new Error(analysis.error);
      if (!Array.isArray(analysis.nodes) || analysis.nodes.length === 0) {
        throw new Error('/api/analyze returned no nodes.');
      }

      setResult({
        nodes: analysis.nodes,
        edges: Array.isArray(analysis.edges) ? analysis.edges : [],
        moves: Array.isArray(analysis.moves) ? analysis.moves : [],
      });
      setOrigin(target);
      setResultRoot(target);
      setStatus('results');
    } catch (err) {
      // The previous result stays on the plate — an error never blanks the view.
      setError(err instanceof Error ? err.message : String(err));
      setStatus('error');
    }
  }

  return (
    <div className="flex h-dvh min-h-0 flex-col">
      <header className="shrink-0 border-b border-rule bg-panel">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3.5">
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="h-3.5 w-0.5 bg-amber" aria-hidden />
            <span className="text-[12px] uppercase tracking-[0.34em] text-ink">
              Cartograph
            </span>
          </div>

          <div className="flex min-w-[280px] flex-1 items-center border border-rule bg-plate focus-within:border-rule-2">
            <label
              htmlFor="root"
              className="shrink-0 border-r border-rule px-3 py-2 text-[9px] uppercase tracking-[0.24em] text-ink-3"
            >
              Root
            </label>
            <input
              id="root"
              value={root}
              onChange={(e) => setRoot(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !busy) runScan();
              }}
              spellCheck={false}
              autoComplete="off"
              placeholder="/home/you"
              disabled={busy}
              className="w-full bg-transparent px-3 py-2 text-[12px] text-ink placeholder:text-ink-3 focus:outline-none disabled:opacity-50"
            />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={runScan}
              disabled={busy}
              className="bg-amber px-5 py-2.5 text-[10px] uppercase tracking-[0.2em] text-[#12100a] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
            >
              Scan
            </button>
            <button
              type="button"
              onClick={loadDemo}
              disabled={busy}
              className="border border-rule px-5 py-2.5 text-[10px] uppercase tracking-[0.2em] text-ink-2 transition-colors hover:border-rule-2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
            >
              Load demo
            </button>
          </div>

          <StatusReadout
            status={status}
            elapsed={elapsed}
            origin={origin}
            count={result.nodes.length}
          />
        </div>

        {error && (
          <div className="flex items-start gap-3 border-t border-rule bg-plate px-5 py-2.5">
            <span className="mt-px shrink-0 text-[9px] uppercase tracking-[0.24em] text-alarm">
              Error
            </span>
            <span className="text-[11px] leading-relaxed break-all text-ink-2">
              {error}
            </span>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setStatus(origin === 'demo' ? 'idle' : 'results');
              }}
              className="ml-auto shrink-0 text-[9px] uppercase tracking-[0.24em] text-ink-3 transition-colors hover:text-ink"
            >
              Dismiss
            </button>
          </div>
        )}
      </header>

      <main className="flex min-h-0 flex-1">
        <section className="relative flex min-w-0 basis-[65%] flex-col">
          {/* Ruled edges — the plate reads as a survey chart, not a blank canvas. */}
          <div
            className="tick-x pointer-events-none absolute inset-x-0 top-0 z-10 h-1.5 opacity-60"
            aria-hidden
          />
          <div
            className="tick-y pointer-events-none absolute inset-y-0 left-0 z-10 w-1.5 opacity-60"
            aria-hidden
          />

          <div className="min-h-0 flex-1">
            <GraphView
              nodes={result.nodes}
              edges={result.edges}
              selectedId={selectedId}
              onNodeClick={setSelectedId}
            />
          </div>

          <Legend order={order} />
        </section>

        <section className="min-w-0 basis-[35%]">
          <SidePanel
            selected={selected}
            moves={result.moves}
            root={resultRoot}
            accent={selected ? colorForCluster(selected.cluster, order) : null}
          />
        </section>
      </main>
    </div>
  );
}

function StatusReadout({
  status,
  elapsed,
  origin,
  count,
}: {
  status: Status;
  elapsed: number;
  origin: string;
  count: number;
}) {
  const busy = status === 'scanning' || status === 'analyzing';

  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <span
        className={`size-1.5 shrink-0 ${
          status === 'error' ? 'bg-alarm' : busy ? 'animate-pulse bg-amber' : 'bg-ink-3'
        }`}
        aria-hidden
      />
      <span className="text-[10px] uppercase tracking-[0.18em] text-ink-2">
        {STAGE_LABEL[status]}
        {busy && <span className="text-ink-3"> {elapsed}s</span>}
      </span>
      {!busy && (
        <span className="max-w-[220px] truncate text-[10px] text-ink-3" title={origin}>
          {count} nodes &middot; {origin}
        </span>
      )}
    </div>
  );
}

function Legend({ order }: { order: string[] }) {
  if (order.length === 0) return null;

  return (
    // Indented past the bottom-left corner, which the dev-server badge occupies.
    <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule bg-panel py-2.5 pr-5 pl-16">
      <span className="text-[9px] uppercase tracking-[0.24em] text-ink-3">Legend</span>
      {order.map((cluster) => (
        <span key={cluster} className="flex items-center gap-2">
          <span
            className="size-[7px] shrink-0"
            style={{ background: colorForCluster(cluster, order) }}
            aria-hidden
          />
          <span className="text-[10px] uppercase tracking-[0.14em] text-ink-2">
            {cluster}
          </span>
        </span>
      ))}
    </div>
  );
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(`Could not reach ${url}. Is the route implemented?`);
  }

  const parsed: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    const message =
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `${url} responded ${res.status}`;
    throw new Error(message);
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`${url} returned a malformed response.`);
  }
  return parsed as T;
}
