import type { TriangleGeometryInput } from './spacecraftTriangleGeometry';

export interface PortalApertureMeasurement {
  status: 'measured' | 'blocked';
  widthM: number | null;
  heightM: number | null;
  plane: 'x-constant' | 'z-constant' | null;
  boundaryVertexCount: number;
  reason: string | null;
}

const TOLERANCE_M = 1e-4;

/**
 * Conservatively measures a single axis-aligned rectangular boundary loop from a
 * dedicated portal-aperture mesh. Coordinates must already be world-space metres.
 * This does not discover holes in arbitrary wall meshes or prove that the loop is
 * unobstructed by other scene geometry.
 */
export function measureRectangularPortalAperture(input: TriangleGeometryInput): PortalApertureMeasurement {
  const positions = input?.positions;
  if (!positions || positions.length < 9 || positions.length % 3 !== 0) {
    throw new Error('Portal geometry requires complete 3D vertex coordinates.');
  }
  const vertexCount = positions.length / 3;
  const indices = input.indices;
  const count = indices ? indices.length : vertexCount;
  if (count < 3 || count % 3 !== 0 || vertexCount > 2_000_000 || count / 3 > 4_000_000) {
    throw new Error('Portal geometry exceeds supported triangle limits or is incomplete.');
  }
  const edgeCounts = new Map<string, { a: number; b: number; count: number }>();
  const edge = (a: number, b: number) => {
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 0 || b < 0 || a >= vertexCount || b >= vertexCount) {
      throw new Error('Portal geometry contains an invalid triangle index.');
    }
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    const existing = edgeCounts.get(key);
    if (existing) existing.count += 1;
    else edgeCounts.set(key, { a, b, count: 1 });
  };
  for (let i = 0; i < count; i += 3) {
    const a = indices ? indices[i] : i;
    const b = indices ? indices[i + 1] : i + 1;
    const c = indices ? indices[i + 2] : i + 2;
    edge(a, b); edge(b, c); edge(c, a);
  }
  const adjacency = new Map<number, Set<number>>();
  for (const item of edgeCounts.values()) {
    if (item.count > 2) return blocked('Non-manifold edge incidence prevents a reliable aperture boundary.', 0);
    if (item.count !== 1) continue;
    if (!adjacency.has(item.a)) adjacency.set(item.a, new Set());
    if (!adjacency.has(item.b)) adjacency.set(item.b, new Set());
    adjacency.get(item.a)!.add(item.b);
    adjacency.get(item.b)!.add(item.a);
  }
  if (adjacency.size < 4 || [...adjacency.values()].some((neighbors) => neighbors.size !== 2)) {
    return blocked('Boundary is open, branched, or does not form closed loops.', adjacency.size);
  }
  const unseen = new Set(adjacency.keys());
  const loops: number[][] = [];
  while (unseen.size) {
    const start = unseen.values().next().value as number;
    const stack = [start], component: number[] = [];
    unseen.delete(start);
    while (stack.length) {
      const current = stack.pop()!;
      component.push(current);
      for (const next of adjacency.get(current)!) if (unseen.delete(next)) stack.push(next);
    }
    loops.push(component);
  }
  if (loops.length !== 1) return blocked('Expected exactly one closed boundary loop in the dedicated aperture mesh.', adjacency.size);
  const vertices = loops[0].map((index) => {
    const x = positions[index * 3], y = positions[index * 3 + 1], z = positions[index * 3 + 2];
    if (![x, y, z].every((v) => typeof v === 'number' && Number.isFinite(v))) throw new Error('Portal coordinates must be finite.');
    return [x, y, z] as const;
  });
  const range = (axis: 0 | 1 | 2) => ({
    min: Math.min(...vertices.map((v) => v[axis])),
    max: Math.max(...vertices.map((v) => v[axis])),
  });
  const x = range(0), y = range(1), z = range(2);
  const plane: 'x-constant' | 'z-constant' | null =
    x.max - x.min <= TOLERANCE_M ? 'x-constant'
      : z.max - z.min <= TOLERANCE_M ? 'z-constant' : null;
  if (!plane || y.max - y.min <= TOLERANCE_M) return blocked('Boundary is not a non-degenerate vertical axis-aligned aperture.', adjacency.size);
  const transverse = plane === 'x-constant' ? z : x;
  const corners = [
    [transverse.min, y.min], [transverse.max, y.min],
    [transverse.max, y.max], [transverse.min, y.max],
  ];
  const hasCorner = (corner: number[]) => vertices.some((v) =>
    Math.abs((plane === 'x-constant' ? v[2] : v[0]) - corner[0]) <= TOLERANCE_M
    && Math.abs(v[1] - corner[1]) <= TOLERANCE_M);
  const onPerimeter = vertices.every((v) => {
    const u = plane === 'x-constant' ? v[2] : v[0];
    return (Math.abs(u - transverse.min) <= TOLERANCE_M || Math.abs(u - transverse.max) <= TOLERANCE_M
      || Math.abs(v[1] - y.min) <= TOLERANCE_M || Math.abs(v[1] - y.max) <= TOLERANCE_M);
  });
  if (!corners.every(hasCorner) || !onPerimeter) return blocked('Boundary is not a complete rectangular aperture loop.', adjacency.size);
  return { status: 'measured', widthM: transverse.max - transverse.min, heightM: y.max - y.min, plane, boundaryVertexCount: adjacency.size, reason: null };
}

function blocked(reason: string, boundaryVertexCount: number): PortalApertureMeasurement {
  return { status: 'blocked', widthM: null, heightM: null, plane: null, boundaryVertexCount, reason };
}
