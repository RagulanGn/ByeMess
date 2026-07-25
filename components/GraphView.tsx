'use client';

import { useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import type { GraphEdge, GraphNode } from '@/lib/types';
import { layoutRadial } from '@/lib/layout';

/**
 * Legend scale for clusters. Deliberately cool and even in lightness so no
 * cluster shouts, and so none of them collide with the amber interface accent.
 */
export const CLUSTER_COLORS = [
  '#6fd3c7',
  '#7fa9f5',
  '#b99bf5',
  '#e8705f',
  '#9bd154',
  '#4fc3e8',
  '#ee7a9b',
  '#d4b84a',
] as const;

/** Cluster order is first-appearance order, matching `layoutRadial`. */
export function clusterOrder(nodes: GraphNode[]): string[] {
  const seen: string[] = [];
  for (const node of nodes) {
    if (!seen.includes(node.cluster)) seen.push(node.cluster);
  }
  return seen;
}

export function colorForCluster(cluster: string, order: string[]): string {
  const i = order.indexOf(cluster);
  return CLUSTER_COLORS[(i < 0 ? 0 : i) % CLUSTER_COLORS.length];
}

type CardData = {
  label: string;
  cluster: string;
  color: string;
  active: boolean;
};

type CardNode = Node<CardData, 'file'>;

function FileCard({ data }: NodeProps<CardNode>) {
  const { label, cluster, color, active } = data;

  return (
    <div
      className="w-[208px] border bg-panel px-3 py-2.5 transition-colors duration-150"
      style={{
        borderColor: active ? color : 'var(--color-rule)',
        background: active ? 'var(--color-raise)' : 'var(--color-panel)',
        boxShadow: active ? `inset 2px 0 0 ${color}` : 'none',
      }}
    >
      {/* Both handles sit at the card's centre and are invisible, so edges are
          drawn centre-to-centre and disappear behind the cards they connect. */}
      <Handle type="target" position={Position.Top} style={HANDLE} />
      <Handle type="source" position={Position.Bottom} style={HANDLE} />

      <div className="flex items-center gap-2">
        <span
          className="size-[7px] shrink-0"
          style={{ background: color }}
          aria-hidden
        />
        <span className="truncate text-[9px] uppercase tracking-[0.18em] text-ink-3">
          {cluster}
        </span>
      </div>
      <div className="mt-1.5 truncate text-[12px] leading-tight text-ink" title={label}>
        {label}
      </div>
    </div>
  );
}

const HANDLE = {
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: 1,
  height: 1,
  minWidth: 1,
  minHeight: 1,
  border: 'none',
  background: 'transparent',
} as const;

const EDGE_LABEL = {
  fill: '#6b7280',
  fontFamily: 'var(--font-mono)',
  fontSize: 9,
  letterSpacing: '0.08em',
  textTransform: 'uppercase' as const,
};

const EDGE_LABEL_BG = {
  fill: '#0a0b0d',
  stroke: '#1e222a',
  strokeWidth: 1,
};

const nodeTypes = { file: FileCard };

type Props = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedId: string | null;
  onNodeClick: (id: string) => void;
};

export default function GraphView({ nodes, edges, selectedId, onNodeClick }: Props) {
  const order = useMemo(() => clusterOrder(nodes), [nodes]);

  const flowNodes = useMemo<CardNode[]>(() => {
    const positions = layoutRadial(nodes);
    return nodes.map((node) => ({
      id: node.id,
      type: 'file' as const,
      position: positions[node.id] ?? { x: 0, y: 0 },
      data: {
        label: node.label,
        cluster: node.cluster,
        color: colorForCluster(node.cluster, order),
        active: node.id === selectedId,
      },
      draggable: false,
    }));
  }, [nodes, order, selectedId]);

  const flowEdges = useMemo<Edge[]>(() => {
    const known = new Set(nodes.map((n) => n.id));
    return edges
      // Drop dangling edges rather than letting React Flow warn on every render.
      .filter((edge) => known.has(edge.source) && known.has(edge.target))
      .map((edge, i) => ({
        id: `${edge.source}->${edge.target}#${i}`,
        source: edge.source,
        target: edge.target,
        type: 'straight' as const,
        label: edge.label,
        labelShowBg: true,
        labelBgPadding: [5, 3] as [number, number],
        labelBgBorderRadius: 0,
        // Set as props, not CSS: React Flow writes these onto the SVG inline,
        // where a stylesheet rule cannot reach them.
        labelStyle: EDGE_LABEL,
        labelBgStyle: EDGE_LABEL_BG,
      }));
  }, [edges, nodes]);

  // Remounting on a change of dataset is the simplest way to re-run fitView.
  const fitKey = `${nodes.length}:${nodes[0]?.id ?? 'empty'}:${order.join('|')}`;

  return (
    <ReactFlow
      key={fitKey}
      nodes={flowNodes}
      edges={flowEdges}
      nodeTypes={nodeTypes}
      onNodeClick={(_, node) => onNodeClick(node.id)}
      fitView
      fitViewOptions={{ padding: 0.16 }}
      minZoom={0.15}
      maxZoom={1.6}
      proOptions={{ hideAttribution: true }}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable
      className="bg-plate"
    >
      <Background
        variant={BackgroundVariant.Cross}
        gap={56}
        size={5}
        color="#1c2029"
      />
      <Controls showInteractive={false} position="bottom-right" />
    </ReactFlow>
  );
}
