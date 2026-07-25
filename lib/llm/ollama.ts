import type { AnalysisResult, LLMProvider, ScannedFile } from "@/lib/types";
import {
  RESULT_SCHEMA,
  SYSTEM_PROMPT,
  buildUserPrompt,
  parseResult,
} from "@/lib/llm/prompt";

const DEFAULT_HOST = "http://localhost:11434";
const DEFAULT_NUM_CTX = 16384;
const TIMEOUT_MS = 300_000;
const CHARS_PER_TOKEN = 3.5;
const CONTEXT_BUDGET = 0.8;

export const ollamaProvider: LLMProvider = {
  name: "ollama",

  async analyze(files: ScannedFile[]): Promise<AnalysisResult> {
    const host = process.env.OLLAMA_HOST ?? DEFAULT_HOST;
    const model = process.env.OLLAMA_MODEL;

    if (!model) {
      throw new Error(
        "OLLAMA_MODEL is not set. Set it to the model tag you pulled, e.g. OLLAMA_MODEL=gemma3:27b.",
      );
    }

    const numCtx = Number(process.env.OLLAMA_NUM_CTX ?? DEFAULT_NUM_CTX);
    if (!Number.isFinite(numCtx) || numCtx <= 0) {
      throw new Error(
        `OLLAMA_NUM_CTX must be a positive number, got "${process.env.OLLAMA_NUM_CTX}".`,
      );
    }

    const userPrompt = buildUserPrompt(files);
    const promptChars = SYSTEM_PROMPT.length + userPrompt.length;
    const estimatedTokens = Math.ceil(promptChars / CHARS_PER_TOKEN);
    const budget = numCtx * CONTEXT_BUDGET;

    // Ollama truncates an over-long prompt silently, which looks like a bad
    // answer rather than a bad request. Refuse loudly instead.
    if (estimatedTokens > budget) {
      throw new Error(
        `Prompt is too large for the Ollama context window: an estimated ${estimatedTokens} tokens ` +
          `(${promptChars} chars / ${CHARS_PER_TOKEN}) exceeds the ${budget}-token budget ` +
          `(80% of num_ctx=${numCtx}). Ollama would silently truncate the prompt. ` +
          `Scan fewer files or raise OLLAMA_NUM_CTX.`,
      );
    }

    const response = await fetch(`${host}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        format: RESULT_SCHEMA,
        keep_alive: "30m",
        options: {
          num_ctx: numCtx,
          temperature: 0.2,
        },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(
        `Ollama at ${host} returned ${response.status} ${response.statusText}: ${await response.text()}`,
      );
    }

    const data = (await response.json()) as { message?: { content?: unknown } };
    const content = data?.message?.content;

    if (typeof content !== "string") {
      throw new Error(
        `Ollama response had no message.content string. Received: ${JSON.stringify(data).slice(0, 500)}`,
      );
    }

    return parseResult(content);
  },
};
