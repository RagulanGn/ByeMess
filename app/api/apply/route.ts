import { promises as fs } from "node:fs";
import path from "node:path";
import { isInside } from "@/lib/fsutil";
import type { ApplyResponse, MoveOp } from "@/lib/types";

async function exists(target: string): Promise<boolean> {
  try {
    await fs.lstat(target);
    return true;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be JSON." }, { status: 400 });
  }

  const { root, moves, dryRun } = (body ?? {}) as {
    root?: unknown;
    moves?: unknown;
    dryRun?: unknown;
  };

  if (typeof root !== "string" || root.trim() === "") {
    return Response.json(
      { error: "root is required and must be a non-empty string." },
      { status: 400 },
    );
  }

  if (!Array.isArray(moves)) {
    return Response.json(
      { error: "moves is required and must be an array of MoveOp." },
      { status: 400 },
    );
  }

  // Absent means dry run. Only an explicit false actually touches the disk.
  const isDryRun = dryRun === undefined ? true : Boolean(dryRun);

  const errors: string[] = [];
  let applied = 0;

  for (const move of moves as MoveOp[]) {
    if (
      typeof move?.from !== "string" ||
      typeof move?.to !== "string" ||
      move.from === "" ||
      move.to === ""
    ) {
      errors.push(`Malformed move, expected { from, to }: ${JSON.stringify(move)}`);
      continue;
    }

    const fromInside = isInside(root, move.from);
    const toInside = isInside(root, move.to);
    if (!fromInside || !toInside) {
      const outside = !fromInside && !toInside ? "both paths" : !fromInside ? "from" : "to";
      errors.push(
        `Refusing move outside root ${root} (${outside}): ${move.from} -> ${move.to}`,
      );
      continue;
    }

    if (isDryRun) {
      console.log(`[apply:dry-run] would move ${move.from} -> ${move.to}`);
      applied += 1;
      continue;
    }

    if (await exists(move.to)) {
      errors.push(`Destination already exists, not overwriting: ${move.to}`);
      continue;
    }

    try {
      await fs.mkdir(path.dirname(move.to), { recursive: true });
      await fs.rename(move.from, move.to);
      applied += 1;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      errors.push(`Failed to move ${move.from} -> ${move.to}: ${reason}`);
    }
  }

  return Response.json({ applied, errors } satisfies ApplyResponse);
}
