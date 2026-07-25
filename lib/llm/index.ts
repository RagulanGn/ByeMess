import type { LLMProvider } from "@/lib/types";
import { gemma4Provider } from "@/lib/llm/gemma4";
import { ollamaProvider } from "@/lib/llm/ollama";

export function getProvider(): LLMProvider {
  const configured = process.env.LLM_PROVIDER ?? "gemma4";

  switch (configured) {
    case "ollama":
      return ollamaProvider;
    case "gemma4":
      return gemma4Provider;
    default:
      throw new Error(
        `Unknown LLM_PROVIDER "${configured}". Valid options are "gemma4" (the default) and "ollama".`,
      );
  }
}
