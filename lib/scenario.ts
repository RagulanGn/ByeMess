import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PROJECT_ROOT } from './paths';

export type Risk = 'security' | 'duplicate' | 'junk' | 'sensitive';

export type ScenarioFile = {
  file: string;
  dest: string;
  reason: string;
  summary: string;
  tags: string[];
  risk?: Risk;
  /** false => le contenu est volontairement exclu de l'index cherchable. */
  indexable?: boolean;
  thinkMs: number;
};

export type HeroQuestion = {
  match: string[];
  answer: string;
  files: string[];
};

export type Scenario = {
  folders: { path: string; label: string }[];
  files: ScenarioFile[];
  heroQuestions: HeroQuestion[];
};

let cache: Scenario | null = null;

export async function loadScenario(): Promise<Scenario> {
  if (cache) return cache;
  const raw = await readFile(path.join(PROJECT_ROOT, 'demo', 'scenario.json'), 'utf8');
  cache = JSON.parse(raw) as Scenario;
  return cache;
}

/** Un fichier isolé pour raison de sécurité n'entre jamais dans l'index. */
export function isIndexable(entry: ScenarioFile): boolean {
  return entry.indexable !== false;
}
