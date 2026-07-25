import { access, mkdir, rename } from 'node:fs/promises';
import path from 'node:path';
import { UnsafePathError, resolveIn, resolveRoot, toRelative } from '@/lib/paths';

async function exists(p: string): Promise<boolean> {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

/**
 * Déplace un fichier à l'intérieur du dossier actif. C'est un vrai fs.rename :
 * le Finder ouvert à côté bouge en direct pendant la démo.
 *
 * Trois garanties tenues ici :
 *  - la racine doit avoir été approuvée (retournée par /api/pick) ;
 *  - tout chemin est validé par resolveIn : aucune sortie de cette racine ;
 *  - jamais d'écrasement : si la destination est occupée, on trouve un nom
 *    libre. Un rename sur un fichier existant le détruirait silencieusement,
 *    et la démo repose sur le fait qu'aucun fichier n'est jamais perdu.
 */
export async function POST(req: Request) {
  let body: { root?: unknown; file?: unknown; dest?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ ok: false, error: 'JSON invalide' }, { status: 400 });
  }

  const { file, dest } = body;
  if (typeof file !== 'string' || typeof dest !== 'string') {
    return Response.json({ ok: false, error: 'file et dest requis' }, { status: 400 });
  }

  try {
    const root = resolveRoot(typeof body.root === 'string' ? body.root : null);
    const from = resolveIn(root, file);
    const destDir = resolveIn(root, dest);

    if (!(await exists(from))) {
      return Response.json({ ok: false, error: `Introuvable : ${file}` }, { status: 404 });
    }

    await mkdir(destDir, { recursive: true });

    const base = path.basename(from);
    const ext = path.extname(base);
    const stem = base.slice(0, base.length - ext.length);

    let to = resolveIn(root, path.join(dest, base));
    let n = 2;
    while (await exists(to)) {
      to = resolveIn(root, path.join(dest, `${stem} (${n})${ext}`));
      n += 1;
    }

    await rename(from, to);

    return Response.json({
      ok: true,
      from: toRelative(root, from),
      to: toRelative(root, to),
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
