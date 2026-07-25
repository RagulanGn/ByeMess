'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { BrainGraph, type GraphLink, type GraphNode } from './BrainGraph';
import { ArrowIcon, SearchIcon } from './icons';

type Hit = { file: string; summary: string; dest: string; score: number };

type AskResult = {
  answer: string;
  highlight: string[];
  hits: Hit[];
  source: 'hero' | 'keyword' | 'empty';
};

const SUGGESTIONS = [
  'the doc where we talked about the Renault roadmap',
  'what security risks do we have?',
  'my invoices',
];

/** Deliberate latency: an instant answer does not read as a search. */
const SEARCH_LATENCY_MS = 500;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Conservative cap for context passed as a URL parameter. */
const URL_CONTEXT_LIMIT = 6000;

function buildMarkdown(question: string, hits: Hit[]): string {
  const lines = [
    `# Context — ${question}`,
    '',
    `${hits.length} document${hits.length > 1 ? 's' : ''} from the Clean Memory index.`,
    '',
  ];
  for (const hit of hits) {
    lines.push(`## ${hit.file}`, '', `**Folder** \`${hit.dest}\``, '', hit.summary, '');
  }
  lines.push('---', '', 'Can you summarise this context and tell me what is missing?');
  return lines.join('\n');
}

export function BrainTab() {
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [links, setLinks] = useState<GraphLink[]>([]);
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');
  const [result, setResult] = useState<AskResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/brain')
      .then((r) => r.json())
      .then((data) => {
        if (cancelled || !data.ok) return;
        setNodes(data.nodes);
        setLinks(data.links);
      })
      .catch(() => {
        /* graph stays empty; the tab still works */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setNotice(null);
    setQuestion(trimmed);
    try {
      const [res] = await Promise.all([
        fetch('/api/ask', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ question: trimmed }),
        }).then((r) => r.json()),
        sleep(SEARCH_LATENCY_MS),
      ]);
      if (res.ok) {
        setResult(res as AskResult);
        setAsked(trimmed);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const sendToLLM = useCallback(async () => {
    if (!result || result.hits.length === 0) return;
    const markdown = buildMarkdown(asked, result.hits);

    // The clipboard is a safety net: if the URL gets truncated, the context
    // can still be pasted by hand.
    try {
      await navigator.clipboard.writeText(markdown);
    } catch {
      /* clipboard denied: carry on, the URL is enough */
    }

    if (markdown.length <= URL_CONTEXT_LIMIT) {
      window.open(`https://chatgpt.com/?q=${encodeURIComponent(markdown)}`, '_blank', 'noopener');
      setNotice(`Context from ${result.hits.length} documents sent to ChatGPT (and copied).`);
    } else {
      window.open('https://chatgpt.com/', '_blank', 'noopener');
      setNotice('Context too long for a URL — copied to your clipboard, paste it in ChatGPT.');
    }
  }, [result, asked]);

  const fileCount = nodes.filter((n) => n.kind === 'file').length;
  const tagCount = nodes.filter((n) => n.kind === 'tag').length;

  return (
    <div className="flex h-full flex-col gap-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(question);
        }}
        className="shrink-0 rounded-card border border-line bg-card p-4"
      >
        <div className="flex items-center gap-3">
          <SearchIcon className="size-4 text-ink-soft" />
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask your company knowledge a question…"
            className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-soft"
          />
          <button
            type="submit"
            disabled={loading || question.trim().length === 0}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[12.5px] font-medium text-white transition-transform hover:-translate-y-px disabled:translate-y-0 disabled:opacity-30"
          >
            {loading ? 'Searching…' : 'Search'}
            {!loading && <ArrowIcon className="size-3.5" />}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => submit(s)}
              className="rounded-full border border-line bg-shell px-3 py-1.5 text-[11.5px] text-ink-mid transition-colors hover:border-line-strong hover:text-ink"
            >
              {s}
            </button>
          ))}
        </div>
      </form>

      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <section className="flex min-h-0 flex-col">
          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-1 items-center justify-center rounded-card border border-line bg-shell"
              >
                <div className="flex items-center gap-2 text-[13px] text-ink-soft">
                  <motion.span
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 1, repeat: Infinity }}
                    className="size-2 rounded-full bg-ink-soft"
                  />
                  Searching the index…
                </div>
              </motion.div>
            ) : result ? (
              <motion.div
                key={asked}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="flex min-h-0 flex-1 flex-col rounded-card border border-line bg-shell p-5"
              >
                <p className="shrink-0 text-[13.5px] leading-relaxed text-ink">{result.answer}</p>

                {result.hits.length > 0 && (
                  <>
                    <ul className="tidy-scroll mt-4 min-h-0 flex-1 space-y-2 overflow-y-auto border-t border-line pt-4 pr-1">
                      {result.hits.map((hit) => (
                        <li key={hit.file} className="rounded-lg bg-card px-3 py-2.5">
                          <div className="flex items-baseline gap-2">
                            <span className="truncate text-[12.5px]">{hit.file}</span>
                            <span className="ml-auto shrink-0 font-mono text-[10.5px] text-ink-soft">
                              {hit.dest}
                            </span>
                          </div>
                          <p className="mt-1 text-[11.5px] leading-snug text-ink-soft">
                            {hit.summary}
                          </p>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-4 shrink-0 border-t border-line pt-4">
                      <button
                        onClick={sendToLLM}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-4 py-2.5 text-[13px] font-medium text-white transition-transform hover:-translate-y-px"
                      >
                        Import context into my LLM
                        <ArrowIcon className="size-3.5" />
                      </button>
                      {notice && (
                        <p className="mt-2 text-center text-[11px] leading-relaxed text-ink-soft">
                          {notice}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-1 flex-col items-center justify-center rounded-card border border-dashed border-line bg-card px-6 text-center"
              >
                <SearchIcon className="size-5 text-ink-soft" />
                <p className="mt-3 text-[13px] text-ink-mid">
                  {fileCount} documents indexed, {tagCount} concepts.
                </p>
                <p className="mt-1 max-w-[32ch] text-[12px] leading-relaxed text-ink-soft">
                  Ask for a document by what it says, not by its file name.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <section className="min-h-0 overflow-hidden rounded-card border border-line bg-card">
          <BrainGraph nodes={nodes} links={links} highlight={result?.highlight ?? []} />
        </section>
      </div>
    </div>
  );
}
