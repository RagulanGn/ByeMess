import { getProvider } from "@/lib/llm";
import type { LLMProvider, ScannedFile } from "@/lib/types";

function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const files = (body as { files?: unknown } | null)?.files;
  if (!Array.isArray(files)) {
    return Response.json(
      { error: "files is required and must be an array of ScannedFile." },
      { status: 400 },
    );
  }

  // Misconfiguration, not an upstream failure — there is no provider to name yet.
  let provider: LLMProvider;
  try {
    provider = getProvider();
  } catch (err) {
    return Response.json({ error: message(err) }, { status: 500 });
  }

  try {
    return Response.json(await provider.analyze(files as ScannedFile[]));
  } catch (err) {
    return Response.json(
      { error: message(err), provider: provider.name },
      { status: 502 },
    );
  }
}
