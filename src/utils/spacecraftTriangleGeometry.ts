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


export type DeclaredCadLengthUnit = 'm' | 'cm' | 'mm' | 'in' | 'ft';
const METRES_PER_UNIT: Record<DeclaredCadLengthUnit, number> = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048 };
/** Convert local CAD positions to world-space metres using an explicit source unit and column-major affine 4x4 transform. */
export function transformCadPositionsToMetres(input: { positions: ArrayLike<number>; matrixWorldElements: ArrayLike<number>; declaredUnit: DeclaredCadLengthUnit }): Float64Array {
  const { positions, matrixWorldElements, declaredUnit } = input;
  if (!positions || !Number.isSafeInteger(positions.length) || positions.length < 3 || positions.length % 3 !== 0 || positions.length / 3 > 2_000_000) throw new Error('CAD positions must contain a bounded list of complete 3D vertices.');
  if (!(declaredUnit in METRES_PER_UNIT)) throw new Error('A supported, explicitly declared CAD length unit is required.');
  if (!matrixWorldElements || matrixWorldElements.length !== 16) throw new Error('CAD world transform must contain exactly 16 matrix elements.');
  const e = Array.from(matrixWorldElements);
  if (e.some((value) => typeof value !== 'number' || !Number.isFinite(value))) throw new Error('CAD world transform must contain only finite values.');
  const tolerance = 1e-12;
  if (Math.abs(e[3]) > tolerance || Math.abs(e[7]) > tolerance || Math.abs(e[11]) > tolerance || Math.abs(e[15] - 1) > tolerance) throw new Error('CAD world transform must be affine, not projective.');
  const determinant = e[0] * (e[5] * e[10] - e[9] * e[6]) - e[4] * (e[1] * e[10] - e[9] * e[2]) + e[8] * (e[1] * e[6] - e[5] * e[2]);
  if (!Number.isFinite(determinant) || Math.abs(determinant) <= 1e-15) throw new Error('CAD world transform must have a non-singular linear component.');
  const factor = METRES_PER_UNIT[declaredUnit], output = new Float64Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    if (![x, y, z].every((value) => typeof value === 'number' && Number.isFinite(value))) throw new Error('CAD positions must contain only finite coordinates.');
    const wx = (e[0] * x + e[4] * y + e[8] * z + e[12]) * factor;
    const wy = (e[1] * x + e[5] * y + e[9] * z + e[13]) * factor;
    const wz = (e[2] * x + e[6] * y + e[10] * z + e[14]) * factor;
    if (![wx, wy, wz].every(Number.isFinite)) throw new Error('CAD world transform produced non-finite metre coordinates.');
    output[i] = wx; output[i + 1] = wy; output[i + 2] = wz;
  }
  return output;
}

export interface CadTriangleGeometryInput extends TriangleGeometryInput {
  /** Explicit source unit for both local vertices and matrix translation. */
  declaredUnit: DeclaredCadLengthUnit;
  /** Column-major affine mesh world transform supplied by the CAD scene. */
  matrixWorldElements: ArrayLike<number>;
}

export interface CadTriangleGeometryAnalysis {
  /** Coordinates after the declared-unit conversion and supplied world transform. */
  worldPositionsM: Float64Array;
  diagnostics: TriangleGeometryDiagnostics;
}

/**
 * Composes the explicit CAD transform with triangle diagnostics so callers cannot
 * accidentally measure local coordinates as if they were world-space metres.
 * The caller remains responsible for proving the declared unit, frame and complete
 * parent-transform chain from trusted CAD provenance.
 */
export function analyzeCadTriangleGeometry(
  input: CadTriangleGeometryInput,
  options: { horizontalNormalYThreshold?: number } = {},
): CadTriangleGeometryAnalysis {
  const worldPositionsM = transformCadPositionsToMetres({
    positions: input.positions,
    matrixWorldElements: input.matrixWorldElements,
    declaredUnit: input.declaredUnit,
  });
  const diagnostics = analyzeTriangleGeometry({ positions: worldPositionsM, indices: input.indices }, options);
  return { worldPositionsM, diagnostics };
}
