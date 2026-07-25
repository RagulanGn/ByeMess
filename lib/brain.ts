import { isIndexable, loadScenario, type ScenarioFile } from './scenario';

/**
 * L'index du « second cerveau », dérivé du même scenario.json que le tri.
 * Les fichiers isolés pour raison de sécurité en sont exclus — c'est le point
 * de la démo : ranger ne veut pas dire tout exposer.
 */

export type GraphNode = {
  id: string;
  label: string;
  kind: 'file' | 'folder' | 'tag';
  /** Dossier de rattachement — sert à colorer les nœuds par groupe. */
  group?: string;
  risk?: string;
};

export type GraphLink = { source: string; target: string };

export type BrainIndex = {
  nodes: GraphNode[];
  links: GraphLink[];
  excludedCount: number;
};

const nodeId = {
  file: (name: string) => `file:${name}`,
  folder: (p: string) => `folder:${p}`,
  tag: (t: string) => `tag:${t}`,
};

export async function buildIndex(): Promise<BrainIndex> {
  const scenario = await loadScenario();
  const indexed = scenario.files.filter(isIndexable);

  const nodes: GraphNode[] = [];
  const links: GraphLink[] = [];
  const seen = new Set<string>();

  const push = (node: GraphNode) => {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    nodes.push(node);
  };

  for (const entry of indexed) {
    push({
      id: nodeId.file(entry.file),
      label: entry.file,
      kind: 'file',
      group: entry.dest,
      risk: entry.risk,
    });

    const folderLabel =
      scenario.folders.find((f) => f.path === entry.dest)?.label ?? entry.dest;
    push({
      id: nodeId.folder(entry.dest),
      label: folderLabel,
      kind: 'folder',
      group: entry.dest,
    });
    links.push({ source: nodeId.file(entry.file), target: nodeId.folder(entry.dest) });

    for (const tag of entry.tags) {
      push({ id: nodeId.tag(tag), label: tag, kind: 'tag' });
      links.push({ source: nodeId.file(entry.file), target: nodeId.tag(tag) });
    }
  }

  return { nodes, links, excludedCount: scenario.files.length - indexed.length };
}

/* ---------- Recherche ---------- */

export type AskResult = {
  answer: string;
  /** Ids de nœuds à surligner dans le graph. */
  highlight: string[];
  hits: { file: string; summary: string; dest: string; score: number }[];
  source: 'hero' | 'keyword' | 'empty';
};

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');
}

/** Sans ce filtre, « the » ou « about » matchent presque tous les résumés. */
const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'these', 'those', 'was', 'were',
  'are', 'has', 'have', 'had', 'what', 'which', 'where', 'when', 'who', 'whom', 'whose',
  'any', 'all', 'some', 'our', 'your', 'their', 'his', 'her', 'its', 'about', 'into',
  'file', 'files', 'folder', 'folders', 'document', 'documents', 'doc', 'docs', 'stuff',
  'thing', 'things', 'find', 'show', 'give', 'need', 'want', 'talking', 'talked', 'said',
  'there', 'here', 'been', 'does', 'did', 'can', 'could', 'would', 'should',
  // quelques mots français : les noms de fichiers du corpus le sont restés
  'les', 'des', 'une', 'pour', 'avec', 'dans', 'sur', 'est', 'sont', 'cette', 'quon',
]);

function scoreEntry(entry: ScenarioFile, terms: string[]): number {
  const haystack = normalize(`${entry.file} ${entry.summary} ${entry.tags.join(' ')}`);
  let score = 0;
  for (const term of terms) {
    if (term.length < 3 || STOPWORDS.has(term)) continue;
    if (normalize(entry.file).includes(term)) score += 3;
    if (normalize(entry.tags.join(' ')).includes(term)) score += 2;
    else if (haystack.includes(term)) score += 1;
  }
  return score;
}

export async function ask(question: string): Promise<AskResult> {
  const scenario = await loadScenario();
  const indexed = scenario.files.filter(isIndexable);
  const q = normalize(question);
  const terms = q.split(/\s+/).filter(Boolean);

  // 1. Questions héros : réponse rédigée, déclenchée dès qu'un de ses mots-clés
  //    apparaît dans la question. L'ordre du tableau fait la priorité.
  for (const hero of scenario.heroQuestions) {
    const matched = hero.match.filter((m) => q.includes(normalize(m)));
    if (matched.length > 0) {
      const heroFiles = hero.files
        .map((name) => scenario.files.find((f) => f.file === name))
        .filter((f): f is ScenarioFile => Boolean(f));

      return {
        answer: hero.answer,
        highlight: heroFiles.filter(isIndexable).map((f) => nodeId.file(f.file)),
        hits: heroFiles.map((f) => ({
          file: f.file,
          summary: f.summary,
          dest: f.dest,
          score: 99,
        })),
        source: 'hero',
      };
    }
  }

  // 2. Repli : scoring par mots-clés sur l'index, pour qu'une question
  //    improvisée renvoie toujours quelque chose de plausible.
  const scored = indexed
    .map((entry) => ({ entry, score: scoreEntry(entry, terms) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  if (scored.length === 0) {
    return {
      answer:
        "Rien dans l'index ne correspond à cette question. L'index couvre les fichiers rangés lors du dernier passage — les fichiers isolés pour raison de sécurité en sont volontairement exclus.",
      highlight: [],
      hits: [],
      source: 'empty',
    };
  }

  const top = scored[0].entry;
  return {
    answer: `${scored.length} document${scored.length > 1 ? 's' : ''} de l'index correspond${scored.length > 1 ? 'ent' : ''} à cette recherche. Le plus proche est ${top.file}, rangé dans ${top.dest} : ${top.summary}`,
    highlight: scored.map(({ entry }) => nodeId.file(entry.file)),
    hits: scored.map(({ entry, score }) => ({
      file: entry.file,
      summary: entry.summary,
      dest: entry.dest,
      score,
    })),
    source: 'keyword',
  };
}
