import { AEGIS_YARD_FLEET } from './aegisYardFleet';
import { assessCadRevisionTraceability, type CadRevisionManifest, type ImportedCadArtifact } from './cadRevisionTraceability';

export interface CadCoordinateFrameDeclaration {
  id: string;
  originDefinition: string;
  axisDefinition: string;
  handedness: 'right-handed' | 'left-handed' | 'unknown';
  declaredBy: string;
}

export interface FleetCadAssociationInput {
  vesselId: string;
  manifest: CadRevisionManifest;
  importedArtifact: ImportedCadArtifact;
  coordinateFrame: CadCoordinateFrameDeclaration;
}

export interface FleetCadAssociationAssessment {
  vesselId: string;
  vesselName: string | null;
  status: 'not-provided' | 'blocked' | 'mismatch' | 'provenance-matched-awaiting-geometry-review';
  manifestRevision: string | null;
  sha256: string | null;
  units: CadRevisionManifest['units'] | null;
  coordinateFrameId: string | null;
  errors: string[];
  warnings: string[];
  verifiedMetadata: string[];
  disclaimer: string;
}

const SAFE_ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;
const MAX_TEXT = 512;

export function assessFleetCadAssociation(
  vesselId: string,
  input?: FleetCadAssociationInput | null,
): FleetCadAssociationAssessment {
  const vessel = AEGIS_YARD_FLEET.find((item) => item.id === vesselId);
  const base = {
    vesselId,
    vesselName: vessel?.name ?? null,
    manifestRevision: input?.manifest.revisionId ?? null,
    sha256: input?.manifest.sha256 ?? null,
    units: input?.manifest.units ?? null,
    coordinateFrameId: input?.coordinateFrame.id ?? null,
    verifiedMetadata: [] as string[],
    disclaimer: 'A provenance match binds supplied file bytes to supplied metadata only. The coordinate frame is a declaration, not independently verified geometry. No mesh, STEP solid, dimensions, mass properties, material, manufacturability or flight suitability are certified.',
  };
  if (!vessel) return { ...base, status: 'blocked', errors: ['Vessel ID is not present in the canonical Aegis fleet registry.'], warnings: [] };
  if (!input) return { ...base, status: 'not-provided', errors: [], warnings: ['No CAD artifact has been associated with this vessel.'] };

  const trace = assessCadRevisionTraceability(input.manifest, input.importedArtifact);
  const errors = [...trace.errors];
  const warnings = [...trace.warnings];
  if (input.manifest.modelId !== vesselId) errors.push('CAD manifest modelId does not match the selected vessel ID.');
  const frame = input.coordinateFrame;
  if (!SAFE_ID.test(frame.id)) errors.push('Coordinate-frame ID must be a stable identifier.');
  if (!frame.originDefinition.trim() || frame.originDefinition.length > MAX_TEXT) errors.push('Coordinate-frame origin definition is required and bounded.');
  if (!frame.axisDefinition.trim() || frame.axisDefinition.length > MAX_TEXT) errors.push('Coordinate-frame axis definition is required and bounded.');
  if (!frame.declaredBy.trim() || frame.declaredBy.length > 128) errors.push('Coordinate-frame declaration author/system is required and bounded.');
  if (!['right-handed', 'left-handed', 'unknown'].includes(frame.handedness)) errors.push('Coordinate-frame handedness is invalid.');
  if (frame.handedness === 'unknown') warnings.push('Coordinate-frame handedness is unknown.');
  warnings.push('Coordinate-frame metadata has not been checked against CAD geometry.');
  warnings.push('CAD geometry must be independently inspected before dimensions, clearances or mass properties can be used.');
  const verifiedMetadata = trace.verifiedFields.map((field) => `artifact.${field}`);
  if (!errors.length) verifiedMetadata.push('manifest.modelId matches canonical vessel ID');
  const importedArtifactMismatch = trace.errors.some((error) =>
    /Imported filename|Imported byte count|Imported artifact digest|does not match the manifest/i.test(error),
  );
  const status = errors.length
    ? (importedArtifactMismatch || input.manifest.modelId !== vesselId || trace.verifiedFields.length > 0 ? 'mismatch' : 'blocked')
    : 'provenance-matched-awaiting-geometry-review';
  return { ...base, status, errors, warnings, verifiedMetadata };
}

export function buildFleetCadAssociationRegister(
  associations: readonly FleetCadAssociationInput[] = [],
) {
  const byVessel = new Map<string, FleetCadAssociationInput>();
  const duplicateVesselIds = new Set<string>();
  for (const association of associations) {
    if (byVessel.has(association.vesselId)) duplicateVesselIds.add(association.vesselId);
    else byVessel.set(association.vesselId, association);
  }
  const vessels = AEGIS_YARD_FLEET.map((vessel) => {
    const assessment = assessFleetCadAssociation(vessel.id, byVessel.get(vessel.id));
    if (duplicateVesselIds.has(vessel.id)) {
      return { ...assessment, status: 'mismatch' as const, errors: [...assessment.errors, 'Multiple CAD associations were supplied for one vessel; select one controlled revision.'] };
    }
    return assessment;
  });
  const unknownVesselAssociations = associations.filter((item) => !AEGIS_YARD_FLEET.some((vessel) => vessel.id === item.vesselId)).length;
  return {
    status: 'CAD_ASSOCIATION_REGISTER_NOT_GEOMETRY_VERIFICATION' as const,
    vesselCount: vessels.length,
    associatedCount: vessels.filter((item) => item.status === 'provenance-matched-awaiting-geometry-review').length,
    missingCount: vessels.filter((item) => item.status === 'not-provided').length,
    blockedOrMismatchedCount: vessels.filter((item) => item.status === 'blocked' || item.status === 'mismatch').length + unknownVesselAssociations,
    vessels,
    interpretation: 'No live CAD artifacts have been supplied to this register. A matching digest proves byte-level identity only; geometry, units interpretation, coordinate-frame correctness and engineering properties still require independent inspection.',
  };
}
