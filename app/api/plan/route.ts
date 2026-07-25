import { getClassifier } from '@/lib/classifier';
import { listTree } from '@/lib/fsx';
import { UnsafePathError, isDemoRoot, resolveRoot } from '@/lib/paths';

/**
 * Renvoie le plan de rangement pour les fichiers à la racine du dossier actif.
 * Ne touche pas au disque.
 *
 * Les décisions étant scriptées par nom de fichier, un dossier quelconque ne
 * produit aucune décision : `skipped` dit combien de fichiers ont été laissés
 * en place, et rien n'est déplacé.
 */
export async function GET(req: Request) {
  try {
    const root = resolveRoot(new URL(req.url).searchParams.get('root'));
    const entries = await listTree(root);
    const rootFiles = entries.filter((e) => !e.isDir && e.parent === '').map((e) => e.name);

    const classifier = getClassifier();
    const decisions = await classifier.classify(rootFiles);

    return Response.json({
      ok: true,
      root,
      isDemo: isDemoRoot(root),
      classifier: classifier.name,
      pending: rootFiles.length,
      skipped: rootFiles.length - decisions.length,
      decisions,
    });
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
