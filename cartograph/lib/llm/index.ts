import type { LLMProvider } from "@/lib/types";
import { anthropicProvider } from "@/lib/llm/anthropic";
import { ollamaProvider } from "@/lib/llm/ollama";

export function getProvider(): LLMProvider {
  const configured = process.env.LLM_PROVIDER ?? "anthropic";

  switch (configured) {
    case "anthropic":
      return anthropicProvider;
    case "ollama":
      return ollamaProvider;
    default:
      throw new Error(
        `Unknown LLM_PROVIDER "${configured}". Valid options are "anthropic" (the default) and "ollama".`,
      );
  }
}
