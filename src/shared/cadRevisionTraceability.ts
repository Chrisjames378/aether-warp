/**
 * CAD revision manifest checks. This binds imported bytes to explicit metadata;
 * it does not parse CAD geometry or certify the design.
 */
export interface CadRevisionManifest {
  schemaVersion: 1;
  modelId: string;
  revisionId: string;
  fileName: string;
  mediaType: string;
  fileSizeBytes: number;
  sha256: string;
  units: 'm' | 'mm' | 'cm' | 'in' | 'ft' | 'unknown';
  exportedAt: string;
  authorOrSystem: string;
  cadApplication: string;
  cadApplicationVersion: string;
  parentRevisionSha256?: string;
}

export interface ImportedCadArtifact {
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
}

export interface CadRevisionTraceabilityResult {
  status: 'blocked' | 'matched' | 'mismatch';
  errors: string[];
  warnings: string[];
  verifiedFields: string[];
  disclaimer: string;
}

const SHA256 = /^[a-f0-9]{64}$/i;
const SAFE_FILE = /^[^\\/\\0]+\.(step|stp|iges|igs|stl|obj|gltf|glb)$/i;

export function validateCadRevisionManifest(manifest: CadRevisionManifest): string[] {
  const errors: string[] = [];
  if (manifest.schemaVersion !== 1) errors.push('Unsupported CAD manifest schema version.');
  if (!manifest.modelId.trim() || !manifest.revisionId.trim()) errors.push('Model and revision identifiers are required.');
  if (!SAFE_FILE.test(manifest.fileName)) errors.push('CAD filename must be a supported, simple file name.');
  if (!manifest.mediaType.trim()) errors.push('Media type is required.');
  if (!Number.isSafeInteger(manifest.fileSizeBytes) || manifest.fileSizeBytes <= 0 || manifest.fileSizeBytes > 100 * 1024 * 1024) errors.push('CAD file size must be between 1 byte and 100 MiB.');
  if (!SHA256.test(manifest.sha256)) errors.push('CAD SHA-256 must be 64 hexadecimal characters.');
  if (!['m', 'mm', 'cm', 'in', 'ft', 'unknown'].includes(manifest.units)) errors.push('Units must be explicit or marked unknown.');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(manifest.exportedAt) || Number.isNaN(Date.parse(manifest.exportedAt))) errors.push('Export timestamp must be an ISO-8601 UTC timestamp.');
  if (!manifest.authorOrSystem.trim() || !manifest.cadApplication.trim() || !manifest.cadApplicationVersion.trim()) errors.push('Author/system and CAD application/version are required.');
  if (manifest.parentRevisionSha256 && !SHA256.test(manifest.parentRevisionSha256)) errors.push('Parent revision SHA-256 is malformed.');
  if (manifest.parentRevisionSha256?.toLowerCase() === manifest.sha256.toLowerCase()) errors.push('A revision cannot be its own parent.');
  return errors;
}

export function assessCadRevisionTraceability(
  manifest: CadRevisionManifest,
  imported: ImportedCadArtifact,
): CadRevisionTraceabilityResult {
  const errors = validateCadRevisionManifest(manifest);
  const warnings: string[] = [];
  const verifiedFields: string[] = [];
  if (manifest.fileName !== imported.fileName) errors.push('Imported filename does not match the manifest.');
  else verifiedFields.push('fileName');
  if (manifest.fileSizeBytes !== imported.fileSizeBytes) errors.push('Imported byte count does not match the manifest.');
  else verifiedFields.push('fileSizeBytes');
  if (!SHA256.test(imported.sha256)) errors.push('Imported artifact digest is not a valid SHA-256 value.');
  else if (manifest.sha256.toLowerCase() !== imported.sha256.toLowerCase()) errors.push('Imported artifact digest does not match the manifest.');
  else verifiedFields.push('sha256');
  if (manifest.units === 'unknown') warnings.push('Source units are unknown; no dimensional interpretation is safe.');
  return {
    status: errors.length ? (verifiedFields.length ? 'mismatch' : 'blocked') : 'matched',
    errors, warnings, verifiedFields,
    disclaimer: 'Byte-level provenance match only. No CAD geometry, dimensions, coordinate frames, material properties, manufacturability or flight suitability are validated.',
  };
}
