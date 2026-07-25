import { cp, mkdir, rm } from 'node:fs/promises';
import { CORPUS_ROOT, SANDBOX_ROOT, assertSafeSandboxRoot, displayPath } from '@/lib/paths';
import { countFiles, listTree } from '@/lib/fsx';

/**
 * Remet la démo à zéro : efface le sandbox de démo et le recrée depuis le corpus.
 *
 * C'est la SEULE opération destructive de l'app, et sa cible est codée en dur
 * sur SANDBOX_ROOT — jamais le dossier choisi par l'utilisateur. Le corpus,
 * lui, n'est jamais modifié : il est lu seulement.
 */
export async function POST() {
  try {
    assertSafeSandboxRoot();
    await rm(SANDBOX_ROOT, { recursive: true, force: true });
    await mkdir(SANDBOX_ROOT, { recursive: true });
    await cp(CORPUS_ROOT, SANDBOX_ROOT, { recursive: true });

    const entries = await listTree(SANDBOX_ROOT);
    return Response.json({
      ok: true,
      root: SANDBOX_ROOT,
      displayPath: displayPath(SANDBOX_ROOT),
      isDemo: true,
      fileCount: countFiles(entries),
      entries,
    });
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
