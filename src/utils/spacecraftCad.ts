export type SpacecraftDimensions = { lengthM: number; widthM: number; heightM: number };

export const NOMINAL_SPACECRAFT_DIMENSIONS: SpacecraftDimensions = {
  lengthM: 142,
  widthM: 36,
  heightM: 24,
};

export function validateSpacecraftDimensions(value: unknown): SpacecraftDimensions {
  if (!value || typeof value !== 'object') throw new Error('CAD dimensions must be an object.');
  const candidate = value as Record<string, unknown>;
  const keys = ['lengthM', 'widthM', 'heightM'] as const;
  for (const key of keys) {
    const n = candidate[key];
    if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0 || n > 1_000_000) {
      throw new Error(`Invalid ${key}: expected a positive finite value in metres.`);
    }
  }
  return { lengthM: candidate.lengthM as number, widthM: candidate.widthM as number, heightM: candidate.heightM as number };
}

/** Convert real-world metres to millimetres on a drawing at 1:scale. */
export function metresToDrawingMillimetres(metres: number, scale: number): number {
  if (!Number.isFinite(metres) || metres <= 0) throw new Error('Dimension must be a positive finite number of metres.');
  if (!Number.isInteger(scale) || scale < 1 || scale > 100_000) throw new Error('Scale must be an integer from 1 to 100000.');
  return (metres * 1000) / scale;
}

export function formatScaledEnvelope(dimensions: SpacecraftDimensions, scale: number) {
  const valid = validateSpacecraftDimensions(dimensions);
  return {
    widthMm: metresToDrawingMillimetres(valid.widthM, scale),
    heightMm: metresToDrawingMillimetres(valid.heightM, scale),
    lengthMm: metresToDrawingMillimetres(valid.lengthM, scale),
  };
}

export function validateCadUpload(file: { name?: string; size?: number; type?: string }) {
  const name = file.name?.toLowerCase() ?? '';
  const extension = name.split('.').pop();
  if (extension !== 'glb') return { valid: false, reason: 'Upload a binary glTF (.glb) exported from FreeCAD/Blender.' };
  if (!Number.isFinite(file.size) || (file.size ?? 0) <= 0) return { valid: false, reason: 'The selected file is empty or unreadable.' };
  if ((file.size ?? 0) > 100 * 1024 * 1024) return { valid: false, reason: 'GLB files must be 100 MB or smaller.' };
  return { valid: true as const, reason: '' };
}
