import os from 'node:os';
import path from 'node:path';

/**
 * Garde-fou des opérations disque.
 *
 * Tout le code qui mute le disque passe par ici. Aucune fonction de ce module
 * ne supprime de fichier : le seul effacement autorisé dans l'app est celui du
 * dossier sandbox de démo (recréé à chaque reset), explicite dans /api/reset.
 */

export const PROJECT_ROOT = process.cwd();
export const CORPUS_ROOT = path.join(PROJECT_ROOT, 'demo', 'Téléchargement');

/**
 * Le sandbox de démo vit HORS du projet, volontairement.
 *
 * Quand il était dans `demo/sandbox`, chaque déplacement modifiait
 * l'arborescence surveillée par le serveur de dev Next, qui rechargeait la page
 * en pleine exécution : l'animation mourait et le run n'était jamais
 * enregistré. Surchargeable via TIDY_SANDBOX.
 */
export const SANDBOX_ROOT =
  process.env.TIDY_SANDBOX ?? path.join(os.homedir(), 'CleanMemory', 'Téléchargement');

export class UnsafePathError extends Error {
  constructor(candidate: string) {
    super(`Chemin refusé : ${candidate}`);
    this.name = 'UnsafePathError';
  }
}

/* ------------------------------------------------------------------ *
 * Racines approuvées
 *
 * L'utilisateur choisit son dossier via le dialogue macOS natif. Le chemin
 * revient donc du serveur, pas du client — mais /api/move reçoit ensuite ce
 * chemin depuis le navigateur. On ne fait pas confiance à cette valeur : seules
 * les racines effectivement renvoyées par /api/pick (plus le sandbox de démo)
 * sont acceptées comme cible d'écriture.
 *
 * Le registre vit sur globalThis pour survivre aux rechargements de modules du
 * serveur de dev, sinon un choix de dossier serait perdu à chaque édition.
 * ------------------------------------------------------------------ */

const globalStore = globalThis as unknown as { __tidyApprovedRoots?: Set<string> };
globalStore.__tidyApprovedRoots ??= new Set<string>();

function approvedRoots(): Set<string> {
  const roots = globalStore.__tidyApprovedRoots!;
  roots.add(path.resolve(SANDBOX_ROOT));
  return roots;
}

export function approveRoot(candidate: string): string {
  const resolved = path.resolve(candidate);
  approvedRoots().add(resolved);
  return resolved;
}

export function resolveRoot(candidate?: string | null): string {
  if (!candidate) return path.resolve(SANDBOX_ROOT);
  const resolved = path.resolve(candidate);
  if (!approvedRoots().has(resolved)) throw new UnsafePathError(candidate);
  return resolved;
}

export function isDemoRoot(root: string): boolean {
  return path.resolve(root) === path.resolve(SANDBOX_ROOT);
}

/* ------------------------------------------------------------------ */

function contains(root: string, candidate: string): boolean {
  return candidate === root || candidate.startsWith(root + path.sep);
}

/**
 * Résout un chemin relatif à l'intérieur d'une racine et refuse tout ce qui
 * s'en échappe (`..`, chemin absolu, octet nul).
 */
export function resolveIn(root: string, relative: string): string {
  if (typeof relative !== 'string' || relative.length === 0) {
    throw new UnsafePathError(String(relative));
  }
  if (relative.includes('\0')) throw new UnsafePathError(relative);

  const resolved = path.resolve(root, relative);
  if (!contains(root, resolved)) throw new UnsafePathError(relative);
  return resolved;
}

/** Chemin absolu raccourci avec `~`, pour affichage dans l'UI. */
export function displayPath(absolute: string): string {
  const home = os.homedir();
  return absolute.startsWith(home) ? `~${absolute.slice(home.length)}` : absolute;
}

/** Chemin relatif à la racine, en séparateurs POSIX. */
export function toRelative(root: string, absolute: string): string {
  return path.relative(root, absolute).split(path.sep).join('/');
}

/**
 * Le reset fait un `rm -rf` sur SANDBOX_ROOT. Comme ce chemin est surchargeable
 * par TIDY_SANDBOX, on refuse explicitement les cibles qui seraient de vrais
 * dossiers de l'utilisateur : une faute de frappe dans une variable
 * d'environnement ne doit pas pouvoir effacer un dossier personnel.
 */
const FORBIDDEN_ROOTS = new Set(
  [
    os.homedir(),
    path.join(os.homedir(), 'Downloads'),
    path.join(os.homedir(), 'Desktop'),
    path.join(os.homedir(), 'Documents'),
    path.join(os.homedir(), 'Téléchargements'),
    path.join(os.homedir(), 'Téléchargement'),
    path.join(os.homedir(), 'Bureau'),
    path.sep,
  ].map((p) => path.resolve(p)),
);

export function assertSafeSandboxRoot(): void {
  const resolved = path.resolve(SANDBOX_ROOT);
  if (FORBIDDEN_ROOTS.has(resolved)) {
    throw new Error(
      `Refus d'utiliser ${resolved} comme sandbox : c'est un dossier personnel réel. Change TIDY_SANDBOX.`,
    );
  }
  if (path.dirname(resolved) === resolved) {
    throw new Error(`Refus d'utiliser la racine du système comme sandbox.`);
  }
}
