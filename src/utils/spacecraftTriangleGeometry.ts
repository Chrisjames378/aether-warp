export interface TriangleGeometryInput {
  /** World-space XYZ positions, in metres, after applying the mesh world transform. */
  positions: ArrayLike<number>;
  /** Optional triangle indices. When omitted, positions are interpreted as non-indexed triangles. */
  indices?: ArrayLike<number>;
}

export interface TriangleGeometryDiagnostics {
  status: 'measured' | 'blocked';
  vertexCount: number;
  triangleCount: number;
  degenerateTriangleCount: number;
  surfaceAreaM2: number;
  nearHorizontalAreaM2: number;
  nearHorizontalAreaFraction: number;
  boundsM: {
    min: [number, number, number];
    max: [number, number, number];
  } | null;
  limitations: string[];
}

const MAX_VERTICES = 2_000_000;
const MAX_TRIANGLES = 4_000_000;
const DEGENERATE_AREA_M2 = 1e-12;
const DEFAULT_HORIZONTAL_NORMAL_Y = 0.95;

/**
 * Computes bounded, deterministic triangle-mesh diagnostics from world-space metre coordinates.
 * This does not classify a surface as a safe floor, infer a room, test connectivity, detect
 * collisions, or establish that the source coordinate frame/units are correct.
 */
export function analyzeTriangleGeometry(
  input: TriangleGeometryInput,
  options: { horizontalNormalYThreshold?: number } = {},
): TriangleGeometryDiagnostics {
  const positions = input?.positions;
  if (!positions || !Number.isSafeInteger(positions.length) || positions.length < 9
    || positions.length % 3 !== 0 || positions.length / 3 > MAX_VERTICES) {
    throw new Error('Triangle geometry positions must contain 3D vertices within the supported limit.');
  }
  const vertexCount = positions.length / 3;
  const indices = input.indices;
  const indexCount = indices ? indices.length : vertexCount;
  if (!Number.isSafeInteger(indexCount) || indexCount < 3 || indexCount % 3 !== 0
    || indexCount / 3 > MAX_TRIANGLES) {
    throw new Error('Triangle geometry must contain a bounded, non-empty list of complete triangles.');
  }
  const threshold = options.horizontalNormalYThreshold ?? DEFAULT_HORIZONTAL_NORMAL_Y;
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 1) {
    throw new Error('Horizontal normal threshold must be greater than zero and at most one.');
  }

  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let vertex = 0; vertex < vertexCount; vertex += 1) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = positions[vertex * 3 + axis];
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error('Triangle geometry positions must contain only finite coordinates.');
      }
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    }
  }

  const vertexAt = (index: number): [number, number, number] => {
    if (!Number.isSafeInteger(index) || index < 0 || index >= vertexCount) {
      throw new Error('Triangle geometry index is outside the supplied vertex array.');
    }
    return [positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]];
  };

  let surfaceAreaM2 = 0;
  let nearHorizontalAreaM2 = 0;
  let degenerateTriangleCount = 0;
  const triangleCount = indexCount / 3;
  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const aIndex = indices ? indices[triangle * 3] : triangle * 3;
    const bIndex = indices ? indices[triangle * 3 + 1] : triangle * 3 + 1;
    const cIndex = indices ? indices[triangle * 3 + 2] : triangle * 3 + 2;
    const a = vertexAt(aIndex);
    const b = vertexAt(bIndex);
    const c = vertexAt(cIndex);
    const ab: [number, number, number] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac: [number, number, number] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross: [number, number, number] = [
      ab[1] * ac[2] - ab[2] * ac[1],
      ab[2] * ac[0] - ab[0] * ac[2],
      ab[0] * ac[1] - ab[1] * ac[0],
    ];
    const twiceArea = Math.hypot(cross[0], cross[1], cross[2]);
    const area = twiceArea / 2;
    if (!Number.isFinite(area)) throw new Error('Triangle geometry produced a non-finite area.');
    if (area <= DEGENERATE_AREA_M2) {
      degenerateTriangleCount += 1;
      continue;
    }
    surfaceAreaM2 += area;
    if (Math.abs(cross[1]) / twiceArea >= threshold) nearHorizontalAreaM2 += area;
  }

  if (!Number.isFinite(surfaceAreaM2) || !Number.isFinite(nearHorizontalAreaM2)) {
    throw new Error('Triangle geometry aggregate measurements exceeded finite numeric range.');
  }
  return {
    status: 'measured',
    vertexCount,
    triangleCount,
    degenerateTriangleCount,
    surfaceAreaM2,
    nearHorizontalAreaM2,
    nearHorizontalAreaFraction: surfaceAreaM2 > 0 ? nearHorizontalAreaM2 / surfaceAreaM2 : 0,
    boundsM: { min, max },
    limitations: [
      'Coordinates are assumed to already be world-space metres; this function does not verify units, scale or coordinate frame.',
      'Near-horizontal triangle area is only a geometric orientation screen, not a floor classification or walkability result.',
      'No connected-component, manifold, watertightness, support-load, slope-continuity or clearance analysis is performed.',
      'No collision, swept-volume, egress, accessibility or human-factors assessment is performed.',
      'A measured mesh is not a certified spacecraft design or safety approval.',
    ],
  };
}
