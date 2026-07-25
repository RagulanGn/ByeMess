import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { UnsafePathError, resolveRoot } from '@/lib/paths';

const run = promisify(execFile);

/** Ouvre le dossier dans le Finder — utile pour montrer le résultat en démo. */
export async function POST(req: Request) {
  let body: { root?: unknown };
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  try {
    const root = resolveRoot(typeof body.root === 'string' ? body.root : null);
    await run('open', [root]);
    return Response.json({ ok: true, root });
  } catch (err) {
    if (err instanceof UnsafePathError) {
      return Response.json({ ok: false, error: err.message }, { status: 400 });
    }
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
