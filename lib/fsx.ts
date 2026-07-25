import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { toRelative } from './paths';

export type Entry = {
  /** Chemin relatif à la racine, séparateurs POSIX. */
  path: string;
  name: string;
  /** Dossier parent relatif à la racine ('' à la racine). */
  parent: string;
  isDir: boolean;
  size: number;
};

/** Liste récursivement une racine. Renvoie [] si elle n'existe pas encore. */
export async function listTree(root: string): Promise<Entry[]> {
  const out: Entry[] = [];

  async function walk(dir: string) {
    let names: string[];
    try {
      names = await readdir(dir);
    } catch {
      return;
    }
    for (const name of names.sort((a, b) => a.localeCompare(b, 'fr'))) {
      if (name === '.DS_Store') continue;
      const abs = path.join(dir, name);
      let info;
      try {
        info = await stat(abs);
      } catch {
        continue; // lien cassé ou fichier disparu entre readdir et stat
      }
      const rel = toRelative(root, abs);
      out.push({
        path: rel,
        name,
        parent: path.dirname(rel) === '.' ? '' : path.dirname(rel),
        isDir: info.isDirectory(),
        size: info.isDirectory() ? 0 : info.size,
      });
      if (info.isDirectory()) await walk(abs);
    }
  }

  await walk(root);
  return out;
}

/** Nombre de fichiers (dossiers exclus) — sert à prouver que rien n'est perdu. */
export function countFiles(entries: Entry[]): number {
  return entries.filter((e) => !e.isDir).length;
}
