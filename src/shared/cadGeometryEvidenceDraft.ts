import type { FleetCadAssociationInput, FleetCadAssociationAssessment } from './fleetCadAssociation';

export interface CadGeometryEvidenceSnapshot {
  topology: {
    meshCount: number;
    triangleCount: number;
    degenerateTriangles: number;
    nonFiniteVertices: number;
    boundaryEdges: number;
    nonManifoldEdges: number;
    closedMeshCount: number;
  };
  enclosedVolumeUnits3: number | null;
  surfaceCentroid: { x: number; y: number; z: number } | null;
  overlapCandidateCount: number;
  review: { status: string; findings: Array<{ code: string; severity: string; message: string }> };
}

export interface CadGeometryComponentSnapshot {
  id: string;
  name: string;
  path: string;
  vertices: number;
  triangles: number;
}

export interface CadGeometryEvidenceDraftInput {
  association: FleetCadAssociationAssessment;
  associationInput: FleetCadAssociationInput;
  artifact: { fileName: string; fileSizeBytes: number; sha256: string };
  geometry: CadGeometryEvidenceSnapshot;
  components: readonly CadGeometryComponentSnapshot[];
}

export interface CadGeometryEvidenceDraft {
  schemaVersion: 1;
  status: 'DRAFT_ONLY_NOT_VERIFIED';
  vesselId: string;
  vesselName: string;
  artifact: { fileName: string; fileSizeBytes: number; sha256: string; revisionId: string };
  coordinateFrame: { id: string; originDefinition: string; axisDefinition: string; handedness: string };
  units: string;
  geometryScreening: CadGeometryEvidenceSnapshot;
  componentInventory: CadGeometryComponentSnapshot[];
  requirementCandidates: Array<{
    requirementId: string;
    domain: 'geometry' | 'cad-revision';
    proposedEvidenceClass: 'derived';
    disposition: 'awaiting-human-review';
  }>;
  limitations: string[];
}

/**
 * Creates a local, non-persistent evidence draft for the geometry and CAD revision
 * requirement shells. It never upgrades a requirement or creates a verified record.
 */
export function buildCadGeometryEvidenceDraft(input: CadGeometryEvidenceDraftInput): CadGeometryEvidenceDraft {
  const { association, associationInput, artifact, geometry, components } = input;
  if (association.status !== 'provenance-matched-awaiting-geometry-review') {
    throw new Error('A provenance-matched vessel association is required before preparing a geometry evidence draft.');
  }
  if (association.vesselId !== associationInput.vesselId
      || associationInput.manifest.modelId !== association.vesselId
      || associationInput.manifest.sha256.toLowerCase() !== artifact.sha256.toLowerCase()
      || associationInput.manifest.fileName !== artifact.fileName
      || associationInput.manifest.fileSizeBytes !== artifact.fileSizeBytes) {
    throw new Error('The geometry evidence draft must bind to the exact matched vessel artifact and revision.');
  }
  if (!/^[a-f0-9]{64}$/i.test(artifact.sha256) || !Number.isSafeInteger(artifact.fileSizeBytes) || artifact.fileSizeBytes <= 0) {
    throw new Error('Artifact digest or byte count is invalid.');
  }
  if (associationInput.manifest.units === 'unknown') {
    throw new Error('Explicit CAD units are required before preparing a geometry evidence draft.');
  }
  const frame = associationInput.coordinateFrame;
  if (association.coordinateFrameId !== frame.id || frame.handedness === 'unknown') {
    throw new Error('A declared coordinate frame with known handedness is required for this draft.');
  }
  const numericMetrics = [
    geometry.topology.meshCount, geometry.topology.triangleCount, geometry.topology.degenerateTriangles,
    geometry.topology.nonFiniteVertices, geometry.topology.boundaryEdges, geometry.topology.nonManifoldEdges,
    geometry.topology.closedMeshCount, geometry.overlapCandidateCount,
  ];
  if (numericMetrics.some((value) => !Number.isSafeInteger(value) || value < 0)) {
    throw new Error('Geometry screening metrics must be finite non-negative integers.');
  }
  if ((geometry.enclosedVolumeUnits3 !== null && (!Number.isFinite(geometry.enclosedVolumeUnits3) || geometry.enclosedVolumeUnits3 < 0))
      || (geometry.surfaceCentroid !== null && ![geometry.surfaceCentroid.x, geometry.surfaceCentroid.y, geometry.surfaceCentroid.z].every(Number.isFinite))) {
    throw new Error('Geometry volume or centroid contains invalid numeric values.');
  }
  if (components.length > 100000 || components.some((part) =>
    !part.id.trim() || !part.name.trim() || !part.path.trim()
    || !Number.isSafeInteger(part.vertices) || part.vertices < 0
    || !Number.isSafeInteger(part.triangles) || part.triangles < 0
  )) {
    throw new Error('Component inventory is invalid or exceeds the draft limit.');
  }
  const vesselName = association.vesselName;
  if (!vesselName) throw new Error('The canonical vessel name is unavailable.');
  const limitations = [
    'This is a local draft only; it is not persisted, signed, or submitted for approval.',
    'Derived mesh screening does not validate the native FreeCAD solid, physical units, datum correctness or export fidelity.',
    'Topology and overlap checks are heuristics; they do not establish watertight assembly validity or exact solid collision.',
    'Surface centroid is not centre of mass. Enclosed mesh volume is not spacecraft mass or displaced volume without verified geometry, units and material definitions.',
    'Component names and triangle counts are inventory metadata, not functional identification or subsystem assignment.',
    'The geometry and CAD revision requirement candidates remain unverified until controlled evidence and independent human review are recorded.',
  ];
  return {
    schemaVersion: 1,
    status: 'DRAFT_ONLY_NOT_VERIFIED',
    vesselId: association.vesselId,
    vesselName,
    artifact: { ...artifact, revisionId: associationInput.manifest.revisionId },
    coordinateFrame: {
      id: frame.id,
      originDefinition: frame.originDefinition,
      axisDefinition: frame.axisDefinition,
      handedness: frame.handedness,
    },
    units: associationInput.manifest.units,
    geometryScreening: geometry,
    componentInventory: components.map((part) => ({ ...part })),
    requirementCandidates: ['geometry', 'cad-revision'].map((domain) => ({
      requirementId: `${association.vesselId}:REQ:${domain.toUpperCase().replace(/-/g, '_')}`,
      domain: domain as 'geometry' | 'cad-revision',
      proposedEvidenceClass: 'derived' as const,
      disposition: 'awaiting-human-review' as const,
    })),
    limitations,
  };
}
