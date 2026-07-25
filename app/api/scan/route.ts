import { promises as fs } from "node:fs";
import { walk } from "@/lib/fsutil";
import type { ScanResponse } from "@/lib/types";

function bad(error: string) {
  return Response.json({ error } satisfies ScanResponse, { status: 400 });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return bad("Request body must be JSON.");
  }

  const rootPath = (body as { rootPath?: unknown } | null)?.rootPath;
  if (typeof rootPath !== "string" || rootPath.trim() === "") {
    return bad("rootPath is required and must be a non-empty string.");
  }

  let stat;
  try {
    stat = await fs.stat(rootPath);
  } catch {
    return bad(`Path does not exist: ${rootPath}`);
  }

  if (!stat.isDirectory()) {
    return bad(`Not a directory: ${rootPath}`);
  }

  return Response.json({ files: await walk(rootPath) } satisfies ScanResponse);
}
