'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';

export type GraphNode = {
  id: string;
  label: string;
  kind: 'file' | 'folder' | 'tag';
  group?: string;
  risk?: string;
};
export type GraphLink = { source: string; target: string };

type SimNode = GraphNode & SimulationNodeDatum;
type SimLink = SimulationLinkDatum<SimNode>;

// Le viewBox suit l'aspect du conteneur, sinon preserveAspectRatio tasse tout
// le graphe dans une bande.
const W = 660;
const H = 520;

const GROUP_COLOR: Record<string, string> = {
  '01_Invoices': '#7c9cbf',
  '02_Clients/Renault': '#c9835f',
  '02_Clients/Airbus': '#8ba884',
  '03_Screenshots': '#ab9dc2',
  '04_Installers': '#a5a5a5',
  '05_Media': '#cdae6d',
  '06_Admin': '#8fa0b8',
  _FOR_REVIEW: '#c4c4c4',
  _SECURITY: '#d0705e',
};

const RADIUS = { file: 5.5, folder: 11, tag: 3.5 } as const;

function colorOf(node: GraphNode): string {
  return (node.group && GROUP_COLOR[node.group]) || '#b4b4b4';
}

export function BrainGraph({
  nodes,
  links,
  highlight,
}: {
  nodes: GraphNode[];
  links: GraphLink[];
  highlight: string[];
}) {
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [hovered, setHovered] = useState<string | null>(null);
  const frame = useRef(0);

  const highlighted = useMemo(() => new Set(highlight), [highlight]);
  const dimmed = highlighted.size > 0;

  useEffect(() => {
    if (nodes.length === 0) return;

    // Un point d'ancrage par dossier, réparti sur un cercle. Sans ça, la
    // simulation étale tout uniformément et on ne lit aucun regroupement.
    const groups = [...new Set(nodes.filter((n) => n.group).map((n) => n.group!))].sort();
    const anchors = new Map<string, { x: number; y: number }>();
    groups.forEach((g, i) => {
      const angle = (i / groups.length) * Math.PI * 2 - Math.PI / 2;
      anchors.set(g, {
        x: W / 2 + Math.cos(angle) * W * 0.26,
        y: H / 2 + Math.sin(angle) * H * 0.28,
      });
    });

    const simNodes: SimNode[] = nodes.map((n) => ({ ...n }));
    const simLinks: SimLink[] = links.map((l) => ({ source: l.source, target: l.target }));

    // Les tags ne sont ancrés nulle part : ils flottent entre les grappes, ce
    // qui rend visible le fait qu'un concept relie plusieurs dossiers.
    const anchorOf = (d: SimNode) => (d.kind === 'tag' ? null : anchors.get(d.group ?? '') ?? null);

    const sim = forceSimulation(simNodes)
      .force(
        'link',
        forceLink<SimNode, SimLink>(simLinks)
          .id((d) => d.id)
          .distance((l) => ((l.target as SimNode).kind === 'tag' ? 42 : 30))
          // Les liens vers les tags sont volontairement mous : les fichiers d'un
          // même dossier partagent leurs tags, et un lien fort les collerait
          // tous au même point.
          .strength((l) => ((l.target as SimNode).kind === 'tag' ? 0.16 : 0.45)),
      )
      .force('charge', forceManyBody().strength((d) => ((d as SimNode).kind === 'folder' ? -300 : -85)))
      // Ancrage volontairement modéré : trop fort, tous les fichiers d'un même
      // dossier s'empilent sur le même point et les libellés deviennent illisibles.
      .force('x', forceX<SimNode>((d) => anchorOf(d)?.x ?? W / 2).strength((d) => (anchorOf(d) ? 0.16 : 0.1)))
      .force('y', forceY<SimNode>((d) => anchorOf(d)?.y ?? H / 2).strength((d) => (anchorOf(d) ? 0.16 : 0.1)))
      .force(
        'collide',
        forceCollide<SimNode>((d) => RADIUS[d.kind] + (d.kind === 'file' ? 10 : 6)).strength(0.9),
      )
      // Recentre le nuage à chaque tick : sans ça l'ensemble dérive dans un coin.
      .force('center', forceCenter(W / 2, H / 2))
      .stop();

    const tick = () => {
      sim.tick(2);
      setPositions(
        Object.fromEntries(simNodes.map((n) => [n.id, { x: n.x ?? W / 2, y: n.y ?? H / 2 }])),
      );
      if (sim.alpha() > 0.012) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame.current);
      sim.stop();
    };
  }, [nodes, links]);

  const at = (id: string) => positions[id];
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" role="img" aria-label="Graphe de l'index">
      <g>
        {links.map((link, i) => {
          const a = at(link.source);
          const b = at(link.target);
          if (!a || !b) return null;
          const lit = highlighted.has(link.source) || highlighted.has(link.target);
          const source = byId.get(link.source);
          return (
            <line
              key={i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={lit && source ? colorOf(source) : '#dedede'}
              strokeWidth={lit ? 1.5 : 0.8}
              opacity={dimmed && !lit ? 0.3 : lit ? 0.9 : 0.6}
            />
          );
        })}
      </g>

      <g>
        {nodes.map((node) => {
          const p = at(node.id);
          if (!p) return null;
          const r = RADIUS[node.kind];
          const lit = highlighted.has(node.id);
          const isHovered = hovered === node.id;
          // Pas de libellé sur simple surlignage : quand six fichiers d'un même
          // dossier s'allument, leurs noms se chevauchent en un pâté illisible.
          // Les noms sont déjà listés dans le panneau de réponse, à gauche.
          const showLabel = node.kind === 'folder' || isHovered;
          const faded = dimmed && !lit;
          const color = colorOf(node);
          const nearRight = p.x > W * 0.7;

          return (
            <g
              key={node.id}
              opacity={faded ? 0.28 : 1}
              onMouseEnter={() => setHovered(node.id)}
              onMouseLeave={() => setHovered(null)}
            >
              {lit && (
                <circle cx={p.x} cy={p.y} r={r + 5.5} fill="none" stroke={color} strokeWidth="1.4" />
              )}
              <circle
                cx={p.x}
                cy={p.y}
                r={r}
                fill={node.kind === 'folder' ? '#141414' : node.kind === 'tag' ? '#ffffff' : color}
                stroke={node.kind === 'tag' ? '#c0c0c0' : node.kind === 'file' ? '#ffffff' : 'none'}
                strokeWidth={node.kind === 'tag' ? 1 : 1.2}
              />
              {showLabel && (
                <text
                  // Près du bord droit, le libellé passe à gauche du nœud :
                  // sinon il sort du cadre et se fait couper.
                  x={nearRight ? p.x - r - 5 : p.x + r + 5}
                  textAnchor={nearRight ? 'end' : 'start'}
                  y={p.y + 3.6}
                  fontSize={node.kind === 'folder' ? 12 : 10.5}
                  fontWeight={node.kind === 'folder' ? 500 : 400}
                  fill={node.kind === 'folder' ? '#141414' : '#4a4a4a'}
                  // Halo blanc : sans lui, un libellé posé sur une arête devient illisible.
                  stroke="#ffffff"
                  strokeWidth="3.5"
                  paintOrder="stroke"
                  className="pointer-events-none select-none"
                >
                  {node.label.length > 32 ? `${node.label.slice(0, 31)}…` : node.label}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
