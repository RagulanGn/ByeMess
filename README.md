# Clean Memory — demo

*Organized company knowledge without the hassle.*

Local file-tidying agent + searchable company knowledge.
Working mockup for the Gemma 4 hackathon (42 Paris), Edge / On-Device track.

## ⚠️ What this demo is, and what it is not

**No model is ever called.** Not Gemma, not Ollama, not any API. Every sorting
decision, every summary and every reason shown in the UI is **hand-written** in
[`demo/scenario.json`](demo/scenario.json).

What *is* real: **the file moves**. The app performs actual `fs.rename` calls in
a sandbox folder. Open a Finder window next to the browser and it reorganizes
live during the demo.

What is simulated: the intelligence, the scale (36 files), the robustness (a few
formats), and the inference latency (`thinkMs` per file).

As it stands this repo **does not satisfy** the hackathon's "Gemma 4 has to do
real work" criterion. See "The seam" below.

## Run it

```bash
npm install
npm run corpus   # generates demo/Téléchargement/ (36 files) from scenario.json
npm run dev      # http://localhost:3977
```

Then in the app: pick a folder → **Start cleanup**.

For the demo, open Finder next to the browser:

```bash
open ~/CleanMemory/Téléchargement
```

**Replaying the demo.** Once a run finishes, the demo folder is sorted and there
is nothing left to move. Two ways to re-arm it:

- Press **⌥⇧R** (Option-Shift-R) anywhere in the page — silent, works from any
  screen, meant for back-to-back runs on stage.
- Reload the page: the panel then offers **Refill the demo folder**. This button
  appears *only* when the folder is empty, so it never clutters the normal
  screen.

## Where the files live

| Path | Role |
| --- | --- |
| `demo/Téléchargement/` | The 36 pristine files, version-controlled. Never modified. |
| `~/CleanMemory/Téléchargement` | The working sandbox. Recreated on every reset. |

The sandbox lives **outside the project** on purpose: when it sat in
`demo/sandbox`, every move touched the tree watched by the Next dev server,
which reloaded the page mid-run and killed the animation. Override with
`TIDY_SANDBOX`.

## Choosing a folder

A browser cannot hand a real absolute path to a server (neither
`input webkitdirectory` nor `showDirectoryPicker` do). Since the server runs
locally, `/api/pick` shells out to `osascript` and shows the **native macOS
folder dialog**, which returns a real POSIX path. macOS only.

Any folder returned that way becomes an *approved root* — `/api/move` refuses to
write anywhere else, so a stray request cannot touch arbitrary paths.

Because decisions are keyed by file name, picking a folder outside the demo
corpus moves **nothing**; the UI says so up front rather than guessing.

## Guarantees enforced by the code

- **No `unlink` anywhere.** Duplicates and suspicious files are *moved* to
  `_FOR_REVIEW/`, never deleted. File count is identical before and after a run.
- **No writes outside the active root**: `lib/paths.ts` validates every path.
- **Reset refuses real personal folders** (`~`, `~/Downloads`, `~/Desktop`…)
  even if `TIDY_SANDBOX` points at one.
- **Files flagged as sensitive are not indexed**: isolated in `_SECURITY/` and
  absent from the knowledge graph.

## The seam

`lib/classifier.ts` is the only place that decides where a file goes:

```ts
interface Classifier {
  classify(files: string[]): Promise<Decision[]>
}
```

- `scriptedClassifier` — reads `demo/scenario.json`. The only real implementation.
- `gemmaClassifier` — a stub that throws, selected via `CLASSIFIER=gemma`.

Wiring a real model = implementing that one method. The rest of the app only
knows the interface.

## Import context into an LLM

The knowledge tab builds a Markdown digest of the matched documents and opens
**ChatGPT** with it prefilled via `?q=` (Claude's web app does not accept a
prefilled query the same way). The digest is also copied to the clipboard as a
fallback when it exceeds the URL budget.

## Structure

```
demo/scenario.json          source of truth: corpus + decisions + hero questions
scripts/make-corpus.mjs     generates the files (genuinely valid PDFs and PNGs)
lib/paths.ts                path guard + approved roots
lib/classifier.ts           the seam
lib/brain.ts                knowledge index + search
app/api/{pick,reveal,reset,files,plan,move,brain,ask}
app/components/             UI (RunPanel, HistoryPanel, BrainGraph, BrainTab)
public/{bg.jpg,accent.jpg}  background artwork
```
