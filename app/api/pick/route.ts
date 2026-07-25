import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { approveRoot, displayPath } from '@/lib/paths';
import { countFiles, listTree } from '@/lib/fsx';

const run = promisify(execFile);

/**
 * Ouvre le vrai dialogue de sélection de dossier de macOS.
 *
 * Un navigateur ne peut pas donner de chemin disque absolu (ni
 * `input webkitdirectory`, ni `showDirectoryPicker`). Comme le serveur tourne
 * en local, on passe par `osascript`, qui affiche le dialogue système natif et
 * renvoie un vrai chemin POSIX.
 *
 * Le chemin retenu est enregistré comme racine approuvée : /api/move n'accepte
 * ensuite d'écrire que dans une racine passée par ici.
 */
export async function POST() {
  if (process.platform !== 'darwin') {
    return Response.json(
      { ok: false, error: 'Le sélecteur natif n’est disponible que sur macOS.' },
      { status: 501 },
    );
  }

  try {
    const { stdout } = await run('osascript', [
      '-e',
      'POSIX path of (choose folder with prompt "Choisir le dossier à ranger")',
    ]);

    // osascript renvoie le chemin avec un slash final.
    const picked = stdout.trim().replace(/\/+$/, '');
    if (!picked) {
      return Response.json({ ok: false, cancelled: true });
    }

    const root = approveRoot(picked);
    const entries = await listTree(root);

    return Response.json({
      ok: true,
      root,
      displayPath: displayPath(root),
      fileCount: countFiles(entries),
      rootFileCount: entries.filter((e) => !e.isDir && e.parent === '').length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // L'utilisateur a fermé le dialogue : ce n'est pas une erreur.
    if (/User canceled|-128/.test(message)) {
      return Response.json({ ok: false, cancelled: true });
    }
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
