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


export type BlueprintView = 'top' | 'side' | 'front';

/** Return a custom physical SVG sheet in millimetres, with the envelope at 1:scale. */
export function createBlueprintSheetLayout(dimensions: SpacecraftDimensions, view: BlueprintView, scale: number, marginMm = 25, titleBandMm = 20) {
  const valid = validateSpacecraftDimensions(dimensions);
  if (!Number.isFinite(marginMm) || marginMm < 5 || marginMm > 100) throw new Error('Blueprint margin must be between 5 and 100 mm.');
  if (!Number.isFinite(titleBandMm) || titleBandMm < 10 || titleBandMm > 100) throw new Error('Blueprint title band must be between 10 and 100 mm.');
  const pair = view === 'front' ? [valid.widthM, valid.heightM] : view === 'side' ? [valid.lengthM, valid.heightM] : [valid.lengthM, valid.widthM];
  const modelWidthMm = metresToDrawingMillimetres(pair[0], scale);
  const modelHeightMm = metresToDrawingMillimetres(pair[1], scale);
  return { widthMm: modelWidthMm + marginMm * 2, heightMm: modelHeightMm + marginMm * 2 + titleBandMm, x: marginMm, y: marginMm, modelWidthMm, modelHeightMm, marginMm, titleBandMm, dimensionA: pair[0], dimensionB: pair[1] };
}

/** Validate the binary glTF 2.0 header before passing untrusted bytes to GLTFLoader. */
export function validateGlbBinary(buffer: ArrayBuffer) {
  if (buffer.byteLength < 12) return { valid: false, reason: 'The GLB file is truncated (header is incomplete).' };
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== 0x46546c67) return { valid: false, reason: 'The file does not contain a valid GLB signature.' };
  if (view.getUint32(4, true) !== 2) return { valid: false, reason: 'Only binary glTF 2.0 files are supported.' };
  const declaredLength = view.getUint32(8, true);
  if (declaredLength !== buffer.byteLength) return { valid: false, reason: 'The GLB header length does not match the uploaded file.' };
  return { valid: true as const, reason: '' };
}

/** Metadata v2 is cryptographically associated with one exact GLB byte stream. */
export function validateCadMetadata(value: unknown): { dimensions: SpacecraftDimensions; glbSha256: string; glbFileName: string } {
  if (!value || typeof value !== 'object') throw new Error('CAD metadata must be a JSON object.');
  const metadata = value as Record<string, unknown>;
  if (metadata.schemaVersion !== 2 || metadata.units !== 'm') {
    throw new Error('Unsupported CAD metadata; expected schemaVersion 2 and metres.');
  }
  if (typeof metadata.glbSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(metadata.glbSha256)) {
    throw new Error('CAD metadata must contain a valid SHA-256 digest for its GLB model.');
  }
  if (typeof metadata.glbFileName !== 'string' || !metadata.glbFileName.trim()) {
    throw new Error('CAD metadata must identify the exported GLB filename.');
  }
  if (metadata.coordinateFrame !== 'gltf-y-up-right-handed') {
    throw new Error('Unsupported coordinate frame; expected glTF Y-up, right-handed.');
  }
  return {
    dimensions: validateSpacecraftDimensions(metadata.dimensions),
    glbSha256: metadata.glbSha256,
    glbFileName: metadata.glbFileName,
  };
}

/** Verify the sidecar against the exact selected GLB before accepting its dimensions. */

/**
 * Compare checksum-bound sidecar dimensions with actual GLB scene bounds.
 * GLB is Y-up; Blender's Z-up axis is exported as glTF Y-up.
 * Thus glTF X/Y/Z map to sidecar length/height/width.
 */
export function validateMeasuredGlbEnvelope(
  metadataDimensions: SpacecraftDimensions,
  measuredGlbSize: { x: number; y: number; z: number },
  toleranceM = 0.02,
): SpacecraftDimensions {
  const expected = validateSpacecraftDimensions(metadataDimensions);
  if (![measuredGlbSize.x, measuredGlbSize.y, measuredGlbSize.z].every((n) => Number.isFinite(n) && n > 0)) {
    throw new Error('The GLB geometry has an empty or invalid measured bounding box.');
  }
  if (!Number.isFinite(toleranceM) || toleranceM < 0 || toleranceM > 10) {
    throw new Error('Geometry comparison tolerance must be between 0 and 10 metres.');
  }
  const measured = { lengthM: measuredGlbSize.x, widthM: measuredGlbSize.z, heightM: measuredGlbSize.y };
  for (const key of ['lengthM', 'widthM', 'heightM'] as const) {
    const allowed = Math.max(toleranceM, expected[key] * 0.01);
    if (Math.abs(measured[key] - expected[key]) > allowed) {
      throw new Error(`CAD metadata ${key} (${expected[key]} m) does not match measured GLB geometry (${measured[key].toFixed(3)} m; tolerance ${allowed.toFixed(3)} m).`);
    }
  }
  return measured;
}

export async function verifyCadMetadataForModel(value: unknown, glb: ArrayBuffer, modelName: string) {
  const metadata = validateCadMetadata(value);
  if (metadata.glbFileName !== modelName) throw new Error('This sidecar names a different GLB file.');
  if (!globalThis.crypto?.subtle) throw new Error('Secure SHA-256 verification is unavailable in this browser context.');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', glb);
  const actual = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (actual !== metadata.glbSha256) throw new Error('CAD metadata checksum does not match the selected GLB. Re-export the model and sidecar together.');
  return metadata.dimensions;
}

export function validateCadUpload(file: { name?: string; size?: number; type?: string }) {
  const name = file.name?.toLowerCase() ?? '';
  const extension = name.split('.').pop();
  if (extension !== 'glb') return { valid: false, reason: 'Upload a binary glTF (.glb) exported from FreeCAD/Blender.' };
  if (!Number.isFinite(file.size) || (file.size ?? 0) <= 0) return { valid: false, reason: 'The selected file is empty or unreadable.' };
  if ((file.size ?? 0) > 100 * 1024 * 1024) return { valid: false, reason: 'GLB files must be 100 MB or smaller.' };
  return { valid: true as const, reason: '' };
}

import * as THREE from 'three';

export type CadComponentRecord = {
  id: string; meshUuid: string; name: string; path: string; vertices: number; triangles: number;
  sizeM: { x: number; y: number; z: number }; centerM: { x: number; y: number; z: number }; surfaceAreaUnits2: number; materials: string[];
};

/** Build a read-only inspection manifest from the imported glTF scene graph. Values use the GLB authored units. */
export function extractCadComponentManifest(root: THREE.Object3D): CadComponentRecord[] {
  root.updateMatrixWorld(true);
  const records: CadComponentRecord[] = [];
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) return;
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const position = object.geometry.getAttribute('position');
    const vertices = position?.count ?? 0;
    const indexCount = object.geometry.index?.count ?? vertices;
    const materials = (Array.isArray(object.material) ? object.material : [object.material]).map((material) => material.name?.trim()).filter((name): name is string => Boolean(name));
    const path: string[] = [];
    let current: THREE.Object3D | null = object;
    while (current && current !== root) { if (current.name.trim()) path.unshift(current.name.trim()); current = current.parent; }
    const componentPath = path.length ? path.join(' / ') : 'Mesh ' + (records.length + 1);
    records.push({ id: records.length + ':' + componentPath, meshUuid: object.uuid, name: object.name.trim() || ('Mesh ' + (records.length + 1)), path: componentPath, vertices, triangles: Math.floor(indexCount / 3), sizeM: { x: size.x, y: size.y, z: size.z }, centerM: { x: center.x, y: center.y, z: center.z }, surfaceAreaUnits2: measureCadSurfaceArea(object), materials: [...new Set(materials)] });
  });
  return records;
}


/** Show every mesh, or isolate the exact manifest mesh by its stable Object3D UUID. */
export function applyCadComponentIsolation(
  root: THREE.Object3D,
  manifest: CadComponentRecord[],
  selectedComponentId: string | null,
): void {
  const selected = selectedComponentId === null
    ? null
    : manifest.find((component) => component.id === selectedComponentId)?.meshUuid ?? null;
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.visible = selected === null || object.uuid === selected;
  });
}

export type CadOrthographicProjection = {
  view: BlueprintView;
  points: Array<{ x: number; y: number }>;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  path: string;
};

/** Project visible mesh vertices into a world-space orthographic plane and return their convex hull.
 * This is a geometry-derived outer silhouette only; it does not perform hidden-line removal.
 */
export function projectCadMeshOrthographic(root: THREE.Object3D, view: BlueprintView): CadOrthographicProjection | null {
  root.updateMatrixWorld(true);
  const projected: Array<{ x: number; y: number }> = [];
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.visible) return;
    const position = object.geometry.getAttribute('position');
    if (!position) return;
    const vertex = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      vertex.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
      const point = view === 'top' ? { x: vertex.x, y: vertex.z }
        : view === 'side' ? { x: vertex.x, y: vertex.y }
        : { x: vertex.z, y: vertex.y };
      if (Number.isFinite(point.x) && Number.isFinite(point.y)) projected.push(point);
    }
  });
  if (projected.length < 3) return null;
  const sorted = projected.sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: typeof sorted[number], a: typeof sorted[number], b: typeof sorted[number]) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: typeof sorted = [];
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) lower.pop();
    lower.push(point);
  }
  const upper: typeof sorted = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const point = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) upper.pop();
    upper.push(point);
  }
  lower.pop(); upper.pop();
  const hull = [...lower, ...upper];
  if (hull.length < 3) return null;
  const xs = hull.map((p) => p.x), ys = hull.map((p) => p.y);
  const bounds = { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
  return { view, points: hull, bounds, path: hull.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ') + ' Z' };
}

export type CadEvidenceReview = {
  status: 'BLOCKED' | 'REVIEW' | 'NO FINDINGS';
  findings: Array<{ code: string; severity: 'error' | 'warning'; message: string; componentId?: string }>;
  disclaimer: string;
};

/** Deterministic metadata completeness screening; not an AI or engineering safety assessment. */
export function createCadEvidenceReview(manifest: CadComponentRecord[]): CadEvidenceReview {
  const findings: CadEvidenceReview['findings'] = [];
  if (!manifest.length) findings.push({ code: 'NO_MESHES', severity: 'error', message: 'No inspectable mesh geometry was found.' });
  for (const part of manifest) {
    if (!part.name.trim() || /^Mesh(?: \d+)?$/i.test(part.name.trim())) findings.push({ code: 'UNNAMED_COMPONENT', severity: 'warning', message: 'Component has no descriptive engineering name.', componentId: part.id });
    if (part.triangles <= 0) findings.push({ code: 'NO_TRIANGLES', severity: 'error', message: 'Component contains no triangle geometry.', componentId: part.id });
    if (!part.materials.length) findings.push({ code: 'MATERIAL_METADATA_MISSING', severity: 'warning', message: 'No material name metadata is available.', componentId: part.id });
  }
  return {
    status: findings.some((finding) => finding.severity === 'error') ? 'BLOCKED' : findings.length ? 'REVIEW' : 'NO FINDINGS',
    findings,
    disclaimer: 'Metadata screening only. No load, fatigue, thermal, radiation, propulsion, life-support or flight-safety analysis is performed.',
  };
}

/** Sum triangle surface area after applying each mesh's world transform. Units are the GLB authored units squared. */
export function measureCadSurfaceArea(root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  let area = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), cross = new THREE.Vector3();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.visible) return;
    const geometry = object.geometry;
    const position = geometry.getAttribute('position');
    if (!position) return;
    const index = geometry.index;
    const count = index ? index.count : position.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const ia = index ? index.getX(i) : i;
      const ib = index ? index.getX(i + 1) : i + 1;
      const ic = index ? index.getX(i + 2) : i + 2;
      a.fromBufferAttribute(position, ia).applyMatrix4(object.matrixWorld);
      b.fromBufferAttribute(position, ib).applyMatrix4(object.matrixWorld);
      c.fromBufferAttribute(position, ic).applyMatrix4(object.matrixWorld);
      ab.subVectors(b, a); ac.subVectors(c, a);
      area += cross.crossVectors(ab, ac).length() * 0.5;
    }
  });
  return area;
}

