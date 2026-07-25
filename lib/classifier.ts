import { loadScenario, type Risk } from './scenario';

/**
 * LA COUTURE.
 *
 * C'est le seul point du code qui décide où va un fichier. Aujourd'hui une
 * seule implémentation existe — `scriptedClassifier` — qui lit les décisions
 * pré-écrites dans demo/scenario.json. AUCUNE inférence n'a lieu : ni Gemma,
 * ni Ollama, ni aucun modèle. La démo est scriptée, assumée comme telle.
 *
 * `gemmaClassifier` est un stub non implémenté. Il existe pour que brancher un
 * vrai modèle plus tard soit un changement contenu à ce fichier, et non une
 * réécriture de l'app : le reste du code ne connaît que l'interface.
 */

export type Decision = {
  file: string;
  dest: string;
  reason: string;
  summary: string;
  tags: string[];
  risk?: Risk;
  /** Latence simulée avant le déplacement, pour que le rythme respire à l'écran. */
  thinkMs: number;
};

export interface Classifier {
  readonly name: string;
  classify(files: string[]): Promise<Decision[]>;
}

const scriptedClassifier: Classifier = {
  name: 'scripted',
  async classify(files) {
    const scenario = await loadScenario();
    const present = new Set(files);
    // On suit l'ordre du scénario (pas celui du disque) : le déroulé à l'écran
    // est ainsi identique à chaque exécution, ce qui compte pour répéter un pitch.
    return scenario.files
      .filter((entry) => present.has(entry.file))
      .map(({ file, dest, reason, summary, tags, risk, thinkMs }) => ({
        file,
        dest,
        reason,
        summary,
        tags,
        risk,
        thinkMs,
      }));
  },
};

const gemmaClassifier: Classifier = {
  name: 'gemma',
  async classify() {
    throw new Error(
      "gemmaClassifier n'est pas implémenté. La démo actuelle est scriptée (CLASSIFIER=scripted).",
    );
  },
};

export function getClassifier(): Classifier {
  return process.env.CLASSIFIER === 'gemma' ? gemmaClassifier : scriptedClassifier;
}
