import type { GraphNode } from './types';

/** Inner and outer ring radius. Members of a wedge alternate between them. */
const RING_RADII = [340, 600];
/** Minimum distance between two node centers on the same ring, in px. */
const MIN_ARC_SPACING = 240;
/** Fraction of a wedge its nodes may occupy, leaving the rest as a gutter. */
const WEDGE_FILL = 0.82;
/** How much of that span a ring fans across before gutters take the remainder. */
const GROUP_FILL = 0.62;
/** Screen coords put -PI/2 at twelve o'clock, so the first cluster starts at the top. */
const START_ANGLE = -Math.PI / 2;

/**
 * Lay nodes out as a radial survey plate: one angular wedge per cluster, and
 * within each wedge two concentric rings so neighbours never collide.
 *
 * Pure — same input always yields the same positions, with no measurement of
 * the DOM and no layout engine.
 */
export function layoutRadial(
  nodes: GraphNode[]
): Record<string, { x: number; y: number }> {
  const positions: Record<string, { x: number; y: number }> = {};
  if (nodes.length === 0) return positions;

  // Group by cluster, preserving first-appearance order so a given result
  // always gets the same wedges (and therefore the same colors) on every render.
  const order: string[] = [];
  const byCluster = new Map<string, GraphNode[]>();
  for (const node of nodes) {
    let members = byCluster.get(node.cluster);
    if (!members) {
      members = [];
      byCluster.set(node.cluster, members);
      order.push(node.cluster);
    }
    members.push(node);
  }

  const wedge = (Math.PI * 2) / order.length;
  const span = wedge * WEDGE_FILL;

  order.forEach((cluster, clusterIndex) => {
    const members = byCluster.get(cluster)!;
    const center = START_ANGLE + clusterIndex * wedge;

    // Deal members alternately onto the inner and outer ring, so consecutive
    // nodes in a wedge are always on different circles.
    const rings: GraphNode[][] = [[], []];
    members.forEach((node, i) => rings[i % 2].push(node));

    rings.forEach((ring, ringIndex) => {
      if (ring.length === 0) return;

      // Push the ring outward if its wedge is too narrow to seat every node at
      // MIN_ARC_SPACING. arc = radius * angle, so radius = arc / angle.
      const requiredArc = MIN_ARC_SPACING * (ring.length - 1);
      const requiredRadius = ring.length > 1 ? requiredArc / span : 0;
      const radius = Math.max(RING_RADII[ringIndex], requiredRadius);

      // Fan the ring across part of its wedge and centre it, leaving the rest as
      // a gutter so clusters stay legible as groups. Never tighter than
      // MIN_ARC_SPACING, never wider than the wedge itself — the radius above
      // guarantees those two bounds cannot cross.
      const comfortable = ring.length > 1 ? (span * GROUP_FILL) / (ring.length - 1) : 0;
      const step =
        ring.length > 1
          ? Math.min(
              Math.max(comfortable, MIN_ARC_SPACING / radius),
              span / (ring.length - 1)
            )
          : 0;
      const first = center - (step * (ring.length - 1)) / 2;

      ring.forEach((node, i) => {
        const angle = first + i * step;
        positions[node.id] = {
          x: Math.round(Math.cos(angle) * radius),
          y: Math.round(Math.sin(angle) * radius),
        };
      });
    });
  });

  return positions;
}
