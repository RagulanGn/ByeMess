# Clean Memory

Clean Memory points an LLM at a messy directory, draws the result as a map, and offers to
tidy it up.

It scans a directory tree, sends the file listing (with short text snippets) to a language
model, and gets back a thematic map: files grouped into clusters, edges between files that
reference each other, and a set of proposed moves into a cleaner folder structure. The map
renders as a radial graph; the moves can be previewed as a dry run and then applied to
disk.

Nothing moves without an explicit apply. Preview is the default.

## Requirements

- Node.js 20+
- A local [Ollama](https://ollama.com) install — either used directly, or through the
  Python `Gemma4` backend in this repo (which itself talks to Ollama)

## Getting started

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. The **Root** field is prefilled with your home directory;
enter any absolute path and press **Scan**.

The app opens on a built-in demo dataset (`lib/demo.ts`) so the graph is never empty —
**Load demo** brings it back at any time, with no network calls and no model required.

## Configuration

Create `.env.local`. Which variables matter depends on `LLM_PROVIDER`.

```bash
LLM_PROVIDER=gemma4   # "gemma4" (default) | "ollama"
```

Everything runs locally — there is no hosted provider and no API key.

### `gemma4` (default)

Talks to the Python service in [`../Gemma4`](../Gemma4), which classifies **one file per
model call** and can parse PDFs, `.docx` and spreadsheets that the Node scanner only sees
as bytes. Start it from the repo root:

```bash
uv run python -m Gemma4.server
```

| Variable | Default | Notes |
| --- | --- | --- |
| `GEMMA4_URL` | `http://127.0.0.1:8077` | |
| `GEMMA4_TIMEOUT_MS` | `900000` | 15 min — one sequential model call per file is slow. |

The service has its own knobs (`GEMMA_MODEL`, `GEMMA_WORKERS`, `GEMMA_MAX_FILES`, …); see
the module docstring in `Gemma4/server.py`. It sorts files into a fixed folder set —
`VACANCE`, `ADMINISTRATIF`, `WORK`, `UNKNOW`, `FRIENDS` — rather than inventing cluster
names, and `GET /health` reports the live configuration.

### `ollama`

Talks to Ollama directly, with no Python service in between, and constrains decoding with
a JSON schema. The model invents its own cluster names here.

| Variable | Default | Notes |
| --- | --- | --- |
| `OLLAMA_MODEL` | — | Required, e.g. `gemma3:27b`. |
| `OLLAMA_HOST` | `http://localhost:11434` | |
| `OLLAMA_NUM_CTX` | `16384` | The prompt is refused if it exceeds 80% of this, because Ollama would silently truncate it. |

Timeout is 5 minutes.

## How it works

```
  Scan            Analyze                Apply
  ────            ───────                ─────
  walk(root)  →   LLMProvider.analyze →  validate → rename
  ScannedFile[]   AnalysisResult         { applied, errors }
```

1. **`POST /api/scan`** walks the tree with `lib/fsutil.ts`. Bounded on purpose: depth 4,
   200 files, 1 MB per file, 500-character snippets, and only for text-ish extensions.
   Dotfiles and the usual noise (`node_modules`, `.git`, `dist`, `.next`, `__pycache__`, …)
   are skipped. Unreadable files and directories are stepped over, not fatal.
2. **`POST /api/analyze`** hands the listing to the configured provider and validates what
   comes back. Every provider — local or remote — runs through the same `parseResult`
   check in `lib/llm/prompt.ts`, so a malformed response is an error with the offending
   text attached, never a broken graph.
3. **`POST /api/apply`** performs the moves. Every `from` and `to` must resolve inside the
   root the result came from, or the move is refused. Existing destinations are never
   overwritten. **`dryRun` defaults to `true`** — only an explicit `dryRun: false` touches
   the disk, and the UI asks for confirmation on top of that.

`GET /api/home` just returns the server's home directory to prefill the root field.

The graph layout (`lib/layout.ts`) is pure and deterministic: one angular wedge per
cluster, two concentric rings inside each wedge. The same result always produces the same
picture, in the same colors.

## Trying it without a real mess

`seed.sh` builds a small, deliberately disorganized tree at `/tmp/messy` — duplicate
`untitled.py` files, a `New folder`, screenshots, cross-referencing markdown notes:

```bash
./seed.sh
# then scan /tmp/messy from the UI
```

## Project layout

```
app/
  page.tsx              client UI, run orchestration, run log
  api/scan/route.ts     directory walk
  api/analyze/route.ts  provider dispatch
  api/apply/route.ts    validated moves
  api/home/route.ts     home-directory prefill
components/
  GraphView.tsx         React Flow canvas, cluster colors
  SidePanel.tsx         node details, cleanup plan, run log
lib/
  types.ts              shared contracts, LLMProvider interface
  fsutil.ts             bounded walk + containment check
  layout.ts             deterministic radial layout
  demo.ts               offline dataset
  llm/                  prompt, parser, and one file per provider
```

Adding a provider means implementing `LLMProvider` (`name` + `analyze`) and registering it
in `lib/llm/index.ts`. Reuse `parseResult` for the response.

## Scripts

| Command | |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serve the build |
| `npm run lint` | ESLint |

## Notes and limits

- **Local runs are slow.** A CPU-only model generates the result JSON a token at a time,
  and the `gemma4` backend makes one call per file. Expect minutes, not seconds; the
  header shows a live elapsed counter and the **Log** tab shows each step's duration.
- **The scan caps out at 200 files.** Large trees are truncated silently by design — point
  Cartograph at a subdirectory rather than at `/`.
- **Small models struggle.** Cluster quality tracks model size closely; a 1B model will
  produce a map, but not a good one.
- **This is a local tool.** The API routes read and rename files anywhere the server
  process can reach, with only the root-containment check between a request and your
  filesystem. Don't expose it to a network you don't control.
