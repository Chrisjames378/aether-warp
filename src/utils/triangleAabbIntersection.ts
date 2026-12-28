import type { TriangleGeometryInput } from './spacecraftTriangleGeometry';

export interface AxisAlignedBoxM {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
}

/** Separating-axis test for one triangle and an axis-aligned box, both in metres. */
export function triangleIntersectsAabb(
  triangle: readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]],
  box: AxisAlignedBoxM,
  toleranceM = 1e-9,
): boolean {
  if (!Number.isFinite(toleranceM) || toleranceM < 0) throw new Error('Intersection tolerance must be finite and non-negative.');
  for (let axis = 0; axis < 3; axis += 1) {
    if (!Number.isFinite(box.min[axis]) || !Number.isFinite(box.max[axis]) || box.max[axis] < box.min[axis]) {
      throw new Error('AABB bounds must be finite and ordered.');
    }
  }
  for (const vertex of triangle) if (vertex.some((value) => !Number.isFinite(value))) throw new Error('Triangle coordinates must be finite.');
  const center = box.min.map((value, i) => (value + box.max[i]) / 2) as [number, number, number];
  const half = box.min.map((value, i) => (box.max[i] - value) / 2 + toleranceM) as [number, number, number];
  const v = triangle.map((point) => point.map((value, i) => value - center[i]) as [number, number, number]);
  const edges = [
    [v[1][0]-v[0][0],v[1][1]-v[0][1],v[1][2]-v[0][2]],
    [v[2][0]-v[1][0],v[2][1]-v[1][1],v[2][2]-v[1][2]],
    [v[0][0]-v[2][0],v[0][1]-v[2][1],v[0][2]-v[2][2]],
  ];
  const axes: number[][] = [[1,0,0],[0,1,0],[0,0,1]];
  const cross = (a: number[], b: number[]) => [
    a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0],
  ];
  axes.push(cross(edges[0], edges[1]));
  for (const edge of edges) {
    axes.push(cross(edge,[1,0,0]),cross(edge,[0,1,0]),cross(edge,[0,0,1]));
  }
  for (const axis of axes) {
    const length = Math.hypot(axis[0],axis[1],axis[2]);
    if (length <= 1e-14) continue;
    const unit = axis.map((value) => value / length);
    const projections = v.map((point) => point[0]*unit[0]+point[1]*unit[1]+point[2]*unit[2]);
    const radius = half[0]*Math.abs(unit[0])+half[1]*Math.abs(unit[1])+half[2]*Math.abs(unit[2]);
    if (Math.min(...projections) > radius || Math.max(...projections) < -radius) return false;
  }
  return true;
}

/**
 * Tests every indexed or non-indexed triangle against an AABB. Inputs must already
 * be transformed to world-space metres. This is a geometric narrow-phase primitive,
 * not a complete path, swept-volume, or human-clearance analysis.
 */
export function meshIntersectsAabb(input: TriangleGeometryInput, box: AxisAlignedBoxM, toleranceM = 1e-9): boolean {
  const positions = input?.positions;
  if (!positions || positions.length < 9 || positions.length % 3 !== 0 || positions.length / 3 > 2_000_000) {
    throw new Error('Mesh positions must contain bounded complete 3D vertices.');
  }
  const indices = input.indices;
  const count = indices ? indices.length : positions.length / 3;
  if (!Number.isSafeInteger(count) || count < 3 || count % 3 !== 0 || count / 3 > 4_000_000) {
    throw new Error('Mesh must contain bounded complete triangles.');
  }
  const vertex = (index: number): [number,number,number] => {
    if (!Number.isSafeInteger(index) || index < 0 || index >= positions.length / 3) throw new Error('Mesh contains an invalid triangle index.');
    const point: [number,number,number] = [positions[index*3],positions[index*3+1],positions[index*3+2]];
    if (!point.every(Number.isFinite)) throw new Error('Mesh coordinates must be finite.');
    return point;
  };
  for (let offset = 0; offset < count; offset += 3) {
    const a = indices ? indices[offset] : offset;
    const b = indices ? indices[offset+1] : offset+1;
    const c = indices ? indices[offset+2] : offset+2;
    if (triangleIntersectsAabb([vertex(a),vertex(b),vertex(c)],box,toleranceM)) return true;
  }
  return false;
}
