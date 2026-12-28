import type { CadBounds3 } from './spacecraftInterior';
import type { TriangleGeometryDiagnostics } from './spacecraftTriangleGeometry';
import type { PortalApertureMeasurement } from './portalApertureGeometry';
import { meshIntersectsAabb } from './triangleAabbIntersection';

export interface SpatialModelBinding {
  fileName: string;
  byteLength: number;
  sha256: string;
  digestAlgorithm: 'SHA-256';
}

export interface WalkableSurfaceReference {
  id: string;
  roomId: string;
  meshPath: string;
  authoredBounds: CadBounds3;
}

export interface PortalClearanceRecord {
  id: string;
  meshPath: string;
  openingWidthM: number;
  openingHeightM: number;
  requiredWidthM: number;
  requiredHeightM: number;
}

export interface SpatialPreflightManifest {
  schemaVersion: 1;
  modelBinding: SpatialModelBinding;
  walkableSurfaces: WalkableSurfaceReference[];
  obstacleMeshPaths: string[];
  portalClearances: PortalClearanceRecord[];
}

export interface SpatialMeshGeometryEvidence { diagnostics: TriangleGeometryDiagnostics; worldPositionsM?: Float64Array; indices?: ArrayLike<number>; portalAperture?: PortalApertureMeasurement; }

export interface SpatialPreflightResult {
  status: 'ready-for-human-review' | 'blocked';
  matchedWalkableSurfacePaths: string[];
  missingWalkableSurfacePaths: string[];
  matchedObstaclePaths: string[];
  missingObstaclePaths: string[];
  portals: Array<{
    id: string;
    geometryStatus: 'measured' | 'blocked' | 'missing';
    clearanceStatus: 'meets-required-clearance' | 'below-required-clearance' | 'unverified-geometry';
    measuredWidthM: number | null;
    measuredHeightM: number | null;
    widthMarginM: number | null;
    heightMarginM: number | null;
  }>;
  walkableGeometry: Array<{ id: string; status: 'measured' | 'missing' | 'outside-authored-bounds' | 'insufficient-horizontal-area'; surfaceAreaM2: number | null; nearHorizontalAreaFraction: number | null }>;
  obstacleGeometry: Array<{ meshPath: string; status: 'measured' | 'missing' | 'triangle-intersects-walkable-envelope'; minimumGapM: number | null }>;
  coverageIssues: string[];
  limitations: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 240;
}

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function validateBounds(value: unknown): CadBounds3 {
  if (!isRecord(value) || !isRecord(value.min) || !isRecord(value.max)) {
    throw new Error('Walkable surface bounds must include min and max vectors.');
  }
  const axes = ['x', 'y', 'z'] as const;
  const min = {} as CadBounds3['min'];
  const max = {} as CadBounds3['max'];
  for (const axis of axes) {
    const low = value.min[axis];
    const high = value.max[axis];
    if (typeof low !== 'number' || !Number.isFinite(low) || typeof high !== 'number' || !Number.isFinite(high) || high <= low) {
      throw new Error('Walkable surface bounds must have finite coordinates and positive volume.');
    }
    min[axis] = low;
    max[axis] = high;
  }
  return { min, max };
}

/** Validate authored spatial references. Values are review inputs, never inferred from model labels. */
export function validateSpatialPreflightManifest(value: unknown): SpatialPreflightManifest {
  if (!isRecord(value) || value.schemaVersion !== 1 || !isRecord(value.modelBinding)) {
    throw new Error('Spatial preflight manifest must use schemaVersion 1 and bind to one exact model.');
  }
  const binding = value.modelBinding;
  if (!validText(binding.fileName) || !Number.isSafeInteger(binding.byteLength) || (binding.byteLength as number) <= 0
    || binding.digestAlgorithm !== 'SHA-256' || typeof binding.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(binding.sha256)) {
    throw new Error('Spatial model binding requires filename, positive byte length and SHA-256 digest.');
  }
  if (!Array.isArray(value.walkableSurfaces) || value.walkableSurfaces.length > 2_000
    || !Array.isArray(value.obstacleMeshPaths) || value.obstacleMeshPaths.length > 5_000
    || !Array.isArray(value.portalClearances) || value.portalClearances.length > 4_000) {
    throw new Error('Spatial preflight arrays are missing or exceed supported limits.');
  }

  const surfaceIds = new Set<string>();
  const surfaces = value.walkableSurfaces.map((item, index): WalkableSurfaceReference => {
    if (!isRecord(item) || !validText(item.id) || !validText(item.roomId) || !validText(item.meshPath)) {
      throw new Error(`Walkable surface ${index + 1} has invalid identity or mesh path.`);
    }
    if (surfaceIds.has(item.id)) throw new Error(`Duplicate walkable surface ID: ${item.id}`);
    surfaceIds.add(item.id);
    return { id: item.id, roomId: item.roomId, meshPath: item.meshPath, authoredBounds: validateBounds(item.authoredBounds) };
  });

  if (!value.obstacleMeshPaths.every(validText) || new Set(value.obstacleMeshPaths).size !== value.obstacleMeshPaths.length) {
    throw new Error('Obstacle mesh paths must be unique, non-empty exact hierarchy paths.');
  }

  const portalIds = new Set<string>();
  const portals = value.portalClearances.map((item, index): PortalClearanceRecord => {
    if (!isRecord(item) || !validText(item.id) || !validText(item.meshPath)
      || !positive(item.openingWidthM) || !positive(item.openingHeightM)
      || !positive(item.requiredWidthM) || !positive(item.requiredHeightM)) {
      throw new Error(`Portal clearance ${index + 1} must have an exact mesh path and positive finite metre dimensions.`);
    }
    if (portalIds.has(item.id)) throw new Error(`Duplicate portal clearance ID: ${item.id}`);
    portalIds.add(item.id);
    return {
      id: item.id, meshPath: item.meshPath,
      openingWidthM: item.openingWidthM, openingHeightM: item.openingHeightM,
      requiredWidthM: item.requiredWidthM, requiredHeightM: item.requiredHeightM,
    };
  });

  return {
    schemaVersion: 1,
    modelBinding: { fileName: binding.fileName, byteLength: binding.byteLength as number, sha256: binding.sha256, digestAlgorithm: 'SHA-256' },
    walkableSurfaces: surfaces,
    obstacleMeshPaths: [...value.obstacleMeshPaths],
    portalClearances: portals,
  };
}

export function verifySpatialModelBinding(
  manifest: SpatialPreflightManifest,
  model: { fileName: string; byteLength: number; sha256: string },
): void {
  const binding = manifest.modelBinding;
  if (binding.fileName !== model.fileName || binding.byteLength !== model.byteLength || binding.sha256 !== model.sha256) {
    throw new Error('Spatial preflight manifest belongs to a different model file or revision.');
  }
}

/**
 * Resolve exact hierarchy references and compare authored portal dimensions.
 * This is a metadata preflight only: mesh-path matching is not surface analysis,
 * and declared aperture dimensions are not measured from triangles.
 */
export function runSpatialPreflight(
  manifest: SpatialPreflightManifest,
  components: readonly { path: string }[],
  geometryByPath: ReadonlyMap<string, SpatialMeshGeometryEvidence> = new Map(),
): SpatialPreflightResult {
  const available = new Set(components.map((component) => component.path));
  const matchedWalkableSurfacePaths = manifest.walkableSurfaces
    .filter((surface) => available.has(surface.meshPath)).map((surface) => surface.meshPath);
  const missingWalkableSurfacePaths = manifest.walkableSurfaces
    .filter((surface) => !available.has(surface.meshPath)).map((surface) => surface.meshPath);
  const walkableGeometry = manifest.walkableSurfaces.map((surface) => {
    const evidence = geometryByPath.get(surface.meshPath)?.diagnostics;
    if (!evidence?.boundsM) return { id: surface.id, status: 'missing' as const, surfaceAreaM2: null, nearHorizontalAreaFraction: null };
    const bounds = evidence.boundsM;
    const toleranceM = 0.02;
    const contained = (['x', 'y', 'z'] as const).every((axis, index) =>
      bounds.min[index] >= surface.authoredBounds.min[axis] - toleranceM
      && bounds.max[index] <= surface.authoredBounds.max[axis] + toleranceM);
    if (!contained) return { id: surface.id, status: 'outside-authored-bounds' as const, surfaceAreaM2: evidence.surfaceAreaM2, nearHorizontalAreaFraction: evidence.nearHorizontalAreaFraction };
    if (evidence.surfaceAreaM2 <= 0 || evidence.nearHorizontalAreaFraction < 0.95) {
      return { id: surface.id, status: 'insufficient-horizontal-area' as const, surfaceAreaM2: evidence.surfaceAreaM2, nearHorizontalAreaFraction: evidence.nearHorizontalAreaFraction };
    }
    return { id: surface.id, status: 'measured' as const, surfaceAreaM2: evidence.surfaceAreaM2, nearHorizontalAreaFraction: evidence.nearHorizontalAreaFraction };
  });
  const matchedObstaclePaths = manifest.obstacleMeshPaths.filter((path) => available.has(path));
  const missingObstaclePaths = manifest.obstacleMeshPaths.filter((path) => !available.has(path));
  const obstacleGeometry = manifest.obstacleMeshPaths.map((meshPath) => {
    const meshEvidence = geometryByPath.get(meshPath);
    const bounds = meshEvidence?.diagnostics.boundsM;
    if (!bounds || !meshEvidence?.worldPositionsM) return { meshPath, status: 'missing' as const, minimumGapM: null };
    const overlappingSurfaces = manifest.walkableSurfaces.filter((surface) => {
      const floor = surface.authoredBounds;
      return (['x', 'y', 'z'] as const).every((axis, index) =>
        bounds.max[index] > floor.min[axis] && bounds.min[index] < floor.max[axis]);
    });
    const triangleIntersection = overlappingSurfaces.some((surface) => {
      const floor = surface.authoredBounds;
      return meshIntersectsAabb(
        { positions: meshEvidence.worldPositionsM!, indices: meshEvidence.indices },
        { min: [floor.min.x, floor.min.y, floor.min.z], max: [floor.max.x, floor.max.y, floor.max.z] },
      );
    });
    if (triangleIntersection) {
      return { meshPath, status: 'triangle-intersects-walkable-envelope' as const, minimumGapM: 0 };
    }
    if (overlappingSurfaces.length > 0) return { meshPath, status: 'measured' as const, minimumGapM: null };
    const verticalGaps = manifest.walkableSurfaces.map((surface) => {
      const floor = surface.authoredBounds;
      if (bounds.max[0] <= floor.min.x || bounds.min[0] >= floor.max.x
        || bounds.max[2] <= floor.min.z || bounds.min[2] >= floor.max.z) return Number.POSITIVE_INFINITY;
      return bounds.min[1] >= floor.max.y ? bounds.min[1] - floor.max.y
        : floor.min.y >= bounds.max[1] ? floor.min.y - bounds.max[1] : 0;
    });
    const finiteGaps = verticalGaps.filter(Number.isFinite);
    return { meshPath, status: 'measured' as const, minimumGapM: finiteGaps.length ? Math.min(...finiteGaps) : null };
  });
  const portals = manifest.portalClearances.map((portal) => {
    const aperture = geometryByPath.get(portal.meshPath)?.portalAperture;
    const geometryStatus = !available.has(portal.meshPath) || !aperture ? 'missing' as const
      : aperture.status === 'measured' ? 'measured' as const : 'blocked' as const;
    const measuredWidthM = geometryStatus === 'measured' ? aperture?.widthM ?? null : null;
    const measuredHeightM = geometryStatus === 'measured' ? aperture?.heightM ?? null : null;
    const widthMarginM = measuredWidthM === null ? null : measuredWidthM - portal.requiredWidthM;
    const heightMarginM = measuredHeightM === null ? null : measuredHeightM - portal.requiredHeightM;
    return {
      id: portal.id, geometryStatus,
      clearanceStatus: geometryStatus !== 'measured' ? 'unverified-geometry' as const
        : widthMarginM! >= 0 && heightMarginM! >= 0 ? 'meets-required-clearance' as const : 'below-required-clearance' as const,
      measuredWidthM, measuredHeightM, widthMarginM, heightMarginM,
    };
  });
  const coverageIssues: string[] = [];
  if (manifest.walkableSurfaces.length === 0) coverageIssues.push('No walkable-surface references were supplied; floor coverage is unknown.');
  if (manifest.obstacleMeshPaths.length === 0) coverageIssues.push('No obstacle inventory was supplied; obstacle coverage is unknown.');
  if (manifest.portalClearances.length === 0) coverageIssues.push('No portal-clearance records were supplied; egress geometry coverage is unknown.');
  const blocked = coverageIssues.length > 0 || missingWalkableSurfacePaths.length > 0 || walkableGeometry.some((surface) => surface.status !== 'measured') || missingObstaclePaths.length > 0 || obstacleGeometry.some((obstacle) => obstacle.status !== 'measured')
    || portals.some((portal) => portal.geometryStatus !== 'measured' || portal.clearanceStatus === 'below-required-clearance');
  return {
    status: blocked ? 'blocked' : 'ready-for-human-review',
    matchedWalkableSurfacePaths,
    missingWalkableSurfacePaths,
    matchedObstaclePaths,
    missingObstaclePaths,
    portals,
    walkableGeometry,
    obstacleGeometry,
    coverageIssues,
    limitations: [
      'A measured walkable mesh is screened for horizontal triangle area and containment in authored bounds only; it does not prove continuous, level or load-bearing floor construction.',
      'Authored bounds are not extracted floor polygons or navigable volumes.',
      'Portal opening dimensions must be measured from a dedicated rectangular aperture mesh; authored opening dimensions are not accepted as geometry evidence.',
      'Obstacle triangles are tested against authored axis-aligned walkable envelopes after a bounds broad phase; this is not mesh-mesh collision, swept-volume clearance or a navigable-space proof.',
      'This result is not a safety assessment, certification or authorization for first-person navigation.',
    ],
  };
}
