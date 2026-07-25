import type { AnalysisResult, ScannedFile } from "@/lib/types";

export const SYSTEM_PROMPT = `You are Cartograph, a filesystem cartographer. You are given a flat list of files scanned from one directory tree. You produce a thematic map of those files and a proposal for a cleaner directory structure.

Respond with ONLY raw JSON. No prose, no explanation, no markdown fences. Your entire response must be a single JSON object.

The JSON object has exactly three keys: "nodes", "edges", and "moves".

nodes: one object per file you consider significant.
  - "id": the file's exact path string, copied verbatim from the input. This MUST match the input path character for character. Do not shorten, rewrite, or normalize it.
  - "label": a short human-readable name for the file.
  - "summary": one sentence on what the file is for.
  - "cluster": the name of the thematic cluster this file belongs to.

Group the files into 4-8 thematic clusters. Cluster names are short, human, title-case topic names ("Build Config", "Meeting Notes", "Invoices") — not folder paths. Every node's "cluster" must be one of the cluster names you chose.

edges: connections between files that share a topic or a dependency.
  - "source" and "target": node ids, i.e. exact file path strings that appear in "nodes".
  - "label": a short verb phrase describing the relationship ("imports", "documents", "configures", "supersedes", "references").
  Only emit an edge when the relationship is real and supported by the file names, extensions, or snippets. Do not connect every pair.

moves: a proposal for a cleaner directory tree, using your cluster names as folder names.
  - "from": the file's current exact path string.
  - "to": the proposed new path. Use the cluster name as the folder, keeping the original file name.
  - "reason": one short sentence on why the file belongs there.
  Only propose a move when it genuinely improves the organization. A file already in the right place needs no move.`;

export function buildUserPrompt(files: ScannedFile[]): string {
  const listing = files
    .map((file, index) => {
      const header = `[${index + 1}] path: ${file.path}\n    name: ${file.name}\n    ext: ${file.ext || "(none)"}\n    size: ${file.size} bytes`;
      return file.snippet
        ? `${header}\n    snippet: ${JSON.stringify(file.snippet)}`
        : `${header}\n    snippet: (not a text file)`;
    })
    .join("\n\n");

  return `Here are ${files.length} scanned files. Map them.

${listing}

Remember: respond with only the raw JSON object, and each node.id must be the exact path string shown above.`;
}

// Mirrors the 200-file hard cap in walk(): a scan can never yield more than 200
// files, so there can never be more than 200 meaningful nodes or moves. Ollama
// compiles these bounds into its decoding grammar, which stops a weak model from
// looping on the same array entry forever (gemma3:1b emitted one edge 10x).
const MAX_ITEMS = 200;

export const RESULT_SCHEMA = {
  type: "object",
  properties: {
    nodes: {
      type: "array",
      maxItems: MAX_ITEMS,
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          summary: { type: "string" },
          cluster: { type: "string" },
        },
        required: ["id", "label", "summary", "cluster"],
        additionalProperties: false,
      },
    },
    edges: {
      type: "array",
      maxItems: MAX_ITEMS,
      items: {
        type: "object",
        properties: {
          source: { type: "string" },
          target: { type: "string" },
          label: { type: "string" },
        },
        required: ["source", "target", "label"],
        additionalProperties: false,
      },
    },
    moves: {
      type: "array",
      maxItems: MAX_ITEMS,
      items: {
        type: "object",
        properties: {
          from: { type: "string" },
          to: { type: "string" },
          reason: { type: "string" },
        },
        required: ["from", "to", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["nodes", "edges", "moves"],
  additionalProperties: false,
};

function stripFences(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("```")) return trimmed;

  // Drop the opening fence line (```, ```json, ```JSON, ...) and any closing fence.
  const withoutOpen = trimmed.replace(/^```[^\n]*\n?/, "");
  return withoutOpen.replace(/\n?```\s*$/, "").trim();
}

function fail(reason: string, raw: string): never {
  throw new Error(
    `${reason} Expected raw JSON matching AnalysisResult. First 500 chars of the response: ${raw.slice(0, 500)}`,
  );
}

function assertStringFields(
  value: unknown,
  fields: readonly string[],
  where: string,
  raw: string,
): void {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(`${where} is not an object.`, raw);
  }
  for (const field of fields) {
    if (typeof (value as Record<string, unknown>)[field] !== "string") {
      fail(`${where} is missing a string "${field}".`, raw);
    }
  }
}

export function parseResult(raw: string): AnalysisResult {
  const cleaned = stripFences(raw);

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    fail(`Response is not valid JSON (${(err as Error).message}).`, raw);
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    fail("Response is not a JSON object.", raw);
  }

  const { nodes, edges, moves } = parsed as Record<string, unknown>;

  if (!Array.isArray(nodes)) fail('Response is missing an array "nodes".', raw);
  if (!Array.isArray(edges)) fail('Response is missing an array "edges".', raw);
  if (!Array.isArray(moves)) fail('Response is missing an array "moves".', raw);

  nodes.forEach((node, i) =>
    assertStringFields(node, ["id", "label", "summary", "cluster"], `nodes[${i}]`, raw),
  );
  edges.forEach((edge, i) =>
    assertStringFields(edge, ["source", "target", "label"], `edges[${i}]`, raw),
  );
  moves.forEach((move, i) =>
    assertStringFields(move, ["from", "to", "reason"], `moves[${i}]`, raw),
  );

  return parsed as AnalysisResult;
}
