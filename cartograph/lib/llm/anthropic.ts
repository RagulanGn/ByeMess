import Anthropic from "@anthropic-ai/sdk";
import type { AnalysisResult, LLMProvider, ScannedFile } from "@/lib/types";
import { SYSTEM_PROMPT, buildUserPrompt, parseResult } from "@/lib/llm/prompt";

const MODEL = "claude-sonnet-4-6";
const MAX_TOKENS = 4000;

export const anthropicProvider: LLMProvider = {
  name: "anthropic",

  async analyze(files: ScannedFile[]): Promise<AnalysisResult> {
    // Constructed per call: the SDK throws when ANTHROPIC_API_KEY is absent, and
    // this module is imported even when the Ollama provider is the one selected.
    const client = new Anthropic();

    const message = await client.messages.create({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserPrompt(files) }],
    });

    const textBlock = message.content.find(
      (block): block is Anthropic.TextBlock => block.type === "text",
    );

    if (!textBlock) {
      throw new Error(
        `${MODEL} returned no text block (stop_reason: ${message.stop_reason}).`,
      );
    }

    if (message.stop_reason === "max_tokens") {
      throw new Error(
        `${MODEL} hit the ${MAX_TOKENS}-token output cap, so the JSON is truncated. Scan fewer files or raise max_tokens.`,
      );
    }

    return parseResult(textBlock.text);
  },
};
