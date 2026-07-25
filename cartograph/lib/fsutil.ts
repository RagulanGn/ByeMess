import { promises as fs } from "node:fs";
import path from "node:path";
import type { ScannedFile } from "@/lib/types";

const MAX_DEPTH = 4;
const MAX_FILES = 200;
const MAX_FILE_BYTES = 1024 * 1024;
const SNIPPET_CHARS = 500;

const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  ".next",
  "build",
  "venv",
  "__pycache__",
  "target",
  ".cache",
]);

const SNIPPET_EXTS = new Set([
  ".txt",
  ".md",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".py",
  ".json",
  ".yml",
  ".toml",
]);

async function readSnippet(file: string): Promise<string | null> {
  try {
    const content = await fs.readFile(file, "utf8");
    return content.slice(0, SNIPPET_CHARS);
  } catch {
    return null;
  }
}

export async function walk(root: string): Promise<ScannedFile[]> {
  const files: ScannedFile[] = [];

  async function visit(dir: string, depth: number): Promise<void> {
    if (depth > MAX_DEPTH || files.length >= MAX_FILES) return;

    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      // Unreadable directory (permissions, race with a delete) — skip it.
      return;
    }

    for (const entry of entries) {
      if (files.length >= MAX_FILES) return;
      if (entry.name.startsWith(".")) continue;

      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        await visit(full, depth + 1);
        continue;
      }

      if (!entry.isFile()) continue;

      try {
        const stat = await fs.stat(full);
        if (stat.size > MAX_FILE_BYTES) continue;

        const ext = path.extname(entry.name).toLowerCase();
        files.push({
          path: full,
          name: entry.name,
          ext,
          size: stat.size,
          snippet: SNIPPET_EXTS.has(ext) ? await readSnippet(full) : null,
        });
      } catch {
        // Unreadable file — skip it and keep going.
        continue;
      }
    }
  }

  await visit(root, 1);
  return files;
}

export function isInside(root: string, candidate: string): boolean {
  const resolvedRoot = path.resolve(root);
  const resolvedCandidate = path.resolve(candidate);
  return resolvedCandidate.startsWith(resolvedRoot + path.sep);
}
