import type { AnalysisResult, LLMProvider, ScannedFile } from "@/lib/types";
import { parseResult } from "@/lib/llm/prompt";

const DEFAULT_URL = "http://127.0.0.1:8077";

// One Ollama round trip per file, sequentially on CPU. A 60-file scan against a
// local model routinely runs past the 5 minutes the Ollama provider allows, so
// this one waits longer before calling it a hang.
const DEFAULT_TIMEOUT_MS = 900_000;

/**
 * Talks to the Python service in Gemma4/ (`uv run python -m Gemma4.server`).
 *
 * Unlike the other providers, the prompt does not live here: the service owns
 * it, because classification is per-file and reuses Gemma4/parsing.py to pull
 * text out of PDFs, .docx and spreadsheets that the scan can only see as bytes.
 * This module just carries the payload and re-validates the shape coming back.
 */
export const gemma4Provider: LLMProvider = {
  name: "gemma4",

  async analyze(files: ScannedFile[]): Promise<AnalysisResult> {
    const url = (process.env.GEMMA4_URL ?? DEFAULT_URL).replace(/\/+$/, "");

    const timeoutMs = Number(process.env.GEMMA4_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS);
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      throw new Error(
        `GEMMA4_TIMEOUT_MS must be a positive number, got "${process.env.GEMMA4_TIMEOUT_MS}".`,
      );
    }

    let response: Response;
    try {
      response = await fetch(`${url}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      // A dead service is the likeliest failure here, and the fetch error alone
      // ("fetch failed") does not say which process is missing.
      throw new Error(
        `Could not reach the Gemma4 service at ${url} (${(err as Error).message}). ` +
          `Start it with \`uv run python -m Gemma4.server\` from the repo root.`,
      );
    }

    const raw = await response.text();

    if (!response.ok) {
      let detail = raw.slice(0, 500);
      try {
        const parsed = JSON.parse(raw) as { error?: unknown };
        if (typeof parsed.error === "string") detail = parsed.error;
      } catch {
        // Not JSON — the raw body is the best detail available.
      }
      throw new Error(
        `Gemma4 service at ${url} returned ${response.status} ${response.statusText}: ${detail}`,
      );
    }

    // The service already emits an AnalysisResult, but it is a separate process
    // on the other side of a socket — validate it like any other model output.
    return parseResult(raw);
  },
};
