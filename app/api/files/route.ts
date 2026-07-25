import { countFiles, listTree } from '@/lib/fsx';
import { UnsafePathError, displayPath, isDemoRoot, resolveRoot } from '@/lib/paths';

export async function GET(req: Request) {
  try {
    const root = resolveRoot(new URL(req.url).searchParams.get('root'));
    const entries = await listTree(root);
    return Response.json({
      ok: true,
      root,
      displayPath: displayPath(root),
      isDemo: isDemoRoot(root),
      fileCount: countFiles(entries),
      entries,
    });
  } catch (err) {
    if (err instanceof UnsafePathError) {
      return Response.json({ ok: false, error: err.message }, { status: 400 });
    }
    throw err;
  }
}
