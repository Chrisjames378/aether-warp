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
  if (!['glb', 'stl', 'obj'].includes(extension ?? '')) {
    return { valid: false, reason: 'Supported formats are binary glTF (.glb), STL (.stl), and OBJ (.obj). Export STEP assemblies from FreeCAD to one of these formats first.' };
  }
  if (!Number.isFinite(file.size) || (file.size ?? 0) <= 0) return { valid: false, reason: 'The selected file is empty or unreadable.' };
  if ((file.size ?? 0) > 100 * 1024 * 1024) return { valid: false, reason: 'CAD files must be 100 MB or smaller.' };
  return { valid: true as const, reason: '' };
}

import * as THREE from 'three';

export type CadComponentRecord = {
  id: string; meshUuid: string; name: string; path: string; vertices: number; triangles: number;
  sizeM: { x: number; y: number; z: number }; centerM: { x: number; y: number; z: number }; surfaceAreaUnits2: number; materials: string[];
};

/**
 * Resolve a mesh to a deterministic hierarchy path within one imported scene.
 * Every segment includes its index in the parent's complete child list. This
 * distinguishes duplicate names and unnamed nodes while remaining stable
 * across repeated parses of the same GLB hierarchy.
 */
export function getCadHierarchyPath(object: THREE.Object3D, root: THREE.Object3D): string {
  const segments: string[] = [];
  let current: THREE.Object3D | null = object;
  while (current && current !== root) {
    const parent: THREE.Object3D | null = current.parent;
    if (!parent) return '';
    const childIndex = parent.children.indexOf(current);
    if (childIndex < 0) return '';
    const name = current.name.trim() || 'unnamed';
    segments.unshift(JSON.stringify(name) + '#' + childIndex);
    current = parent;
  }
  return current === root ? segments.join(' / ') : '';
}

/** Build a read-only inspection manifest from the imported glTF scene graph. Values use the GLB authored units. */
export function extractCadComponentManifest(root: THREE.Object3D): CadComponentRecord[] {
  root.updateMatrixWorld(true);
  const records: CadComponentRecord[] = [];
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    // Match the rendered scene, including visibility inherited from parent groups.
    if (!isCadObjectEffectivelyVisible(object, root)) return;
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) return;
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const position = object.geometry.getAttribute('position');
    const vertices = position?.count ?? 0;
    const indexCount = object.geometry.index?.count ?? vertices;
    const materials = (Array.isArray(object.material) ? object.material : [object.material]).map((material) => material.name?.trim()).filter((name): name is string => Boolean(name));
    const componentPath = getCadHierarchyPath(object, root) || 'unresolved-hierarchy-' + (records.length + 1);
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

/** True only when a scene object and every ancestor through the supplied model root are visible. */
export function isCadObjectEffectivelyVisible(object: THREE.Object3D, root: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object;
  while (current) {
    if (!current.visible) return false;
    if (current === root) return true;
    current = current.parent;
  }
  return false;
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
    if (!(object instanceof THREE.Mesh) || !isCadObjectEffectivelyVisible(object, root)) return;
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
    if (!(object instanceof THREE.Mesh) || !isCadObjectEffectivelyVisible(object, root)) return;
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



export type CadTopologyReport = { meshCount: number; triangleCount: number; degenerateTriangles: number; nonFiniteVertices: number; boundaryEdges: number; nonManifoldEdges: number; closedMeshCount: number };

/** Coordinate-welded edge-count screening; not a substitute for CAD-kernel validation. */
export function analyzeCadMeshTopology(root: THREE.Object3D): CadTopologyReport {
  root.updateMatrixWorld(true);
  const report: CadTopologyReport = { meshCount: 0, triangleCount: 0, degenerateTriangles: 0, nonFiniteVertices: 0, boundaryEdges: 0, nonManifoldEdges: 0, closedMeshCount: 0 };
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
  const key = (p: THREE.Vector3) => Math.round(p.x * 1e6) + "," + Math.round(p.y * 1e6) + "," + Math.round(p.z * 1e6);
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !isCadObjectEffectivelyVisible(object, root)) return;
    const position = object.geometry.getAttribute("position");
    if (!position) return;
    report.meshCount++;
    const keys: string[] = [];
    for (let i = 0; i < position.count; i++) { v.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld); if (![v.x, v.y, v.z].every(Number.isFinite)) report.nonFiniteVertices++; keys.push(key(v)); }
    const counts = new Map<string, number>();
    const addEdge = (x: string, y: string) => { const edge = x < y ? x + "|" + y : y + "|" + x; counts.set(edge, (counts.get(edge) || 0) + 1); };
    const index = object.geometry.index, count = index ? index.count : position.count;
    for (let i = 0; i + 2 < count; i += 3) {
      const ia = index ? index.getX(i) : i, ib = index ? index.getX(i + 1) : i + 1, ic = index ? index.getX(i + 2) : i + 2;
      a.fromBufferAttribute(position, ia).applyMatrix4(object.matrixWorld); b.fromBufferAttribute(position, ib).applyMatrix4(object.matrixWorld); c.fromBufferAttribute(position, ic).applyMatrix4(object.matrixWorld);
      ab.subVectors(b, a); ac.subVectors(c, a); if (ab.cross(ac).lengthSq() <= 1e-20) report.degenerateTriangles++;
      report.triangleCount++; addEdge(keys[ia], keys[ib]); addEdge(keys[ib], keys[ic]); addEdge(keys[ic], keys[ia]);
    }
    let boundary = 0, nonManifold = 0;
    for (const n of counts.values()) { if (n === 1) boundary++; else if (n > 2) nonManifold++; }
    report.boundaryEdges += boundary; report.nonManifoldEdges += nonManifold;
    if (counts.size && boundary === 0 && nonManifold === 0) report.closedMeshCount++;
  });
  return report;
}

/** Volume in authored GLB units³; returns null unless all visible mesh surfaces pass the closed-edge heuristic. */
export function measureCadEnclosedVolume(root: THREE.Object3D): number | null {
  const topology = analyzeCadMeshTopology(root);
  if (!topology.meshCount || topology.closedMeshCount !== topology.meshCount || topology.degenerateTriangles || topology.nonFiniteVertices) return null;
  root.updateMatrixWorld(true);
  let volume = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), cross = new THREE.Vector3();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !isCadObjectEffectivelyVisible(object, root)) return;
    const p = object.geometry.getAttribute("position"); if (!p) return;
    const index = object.geometry.index, count = index ? index.count : p.count;
    for (let i = 0; i + 2 < count; i += 3) {
      a.fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(object.matrixWorld);
      b.fromBufferAttribute(p, index ? index.getX(i + 1) : i + 1).applyMatrix4(object.matrixWorld);
      c.fromBufferAttribute(p, index ? index.getX(i + 2) : i + 2).applyMatrix4(object.matrixWorld);
      volume += a.dot(cross.crossVectors(b, c)) / 6;
    }
  });
  return Math.abs(volume);
}

/** Area-weighted surface centroid in authored GLB coordinates. */
export function measureCadSurfaceCentroid(root: THREE.Object3D): { x: number; y: number; z: number } | null {
  root.updateMatrixWorld(true);
  let total = 0, x = 0, y = 0, z = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3(), cross = new THREE.Vector3();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !isCadObjectEffectivelyVisible(object, root)) return;
    const p = object.geometry.getAttribute("position"); if (!p) return;
    const index = object.geometry.index, count = index ? index.count : p.count;
    for (let i = 0; i + 2 < count; i += 3) {
      a.fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(object.matrixWorld);
      b.fromBufferAttribute(p, index ? index.getX(i + 1) : i + 1).applyMatrix4(object.matrixWorld);
      c.fromBufferAttribute(p, index ? index.getX(i + 2) : i + 2).applyMatrix4(object.matrixWorld);
      ab.subVectors(b, a); ac.subVectors(c, a); const area = cross.crossVectors(ab, ac).length() / 2;
      total += area; x += (a.x + b.x + c.x) * area / 3; y += (a.y + b.y + c.y) * area / 3; z += (a.z + b.z + c.z) * area / 3;
    }
  });
  return total > 0 ? { x: x / total, y: y / total, z: z / total } : null;
}


export type CadOverlapCandidate = { firstComponentId: string; secondComponentId: string; overlap: { x: number; y: number; z: number }; intersectionVolumeUnits3: number };

/** Broad-phase component envelope overlaps. Results are candidates, not exact solid collision findings. */
export function findCadComponentOverlaps(manifest: CadComponentRecord[], tolerance = 1e-6): CadOverlapCandidate[] {
  if (!Array.isArray(manifest)) throw new Error("Component manifest must be an array.");
  if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > 1) throw new Error("Overlap tolerance must be between 0 and 1 GLB units.");
  const ids = new Set<string>();
  const intervals = manifest.map((component, index) => {
    if (!component || typeof component.id !== "string" || !component.id.trim()) throw new Error(`Component at index ${index} has no stable ID.`);
    if (ids.has(component.id)) throw new Error(`Duplicate component ID: ${component.id}.`);
    ids.add(component.id);
    for (const axis of ["x", "y", "z"] as const) {
      const size = component.sizeM?.[axis], center = component.centerM?.[axis];
      if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) throw new Error(`Component ${component.id} has an invalid ${axis} envelope size.`);
      if (typeof center !== "number" || !Number.isFinite(center)) throw new Error(`Component ${component.id} has an invalid ${axis} envelope centre.`);
      if (!Number.isFinite(center - size / 2) || !Number.isFinite(center + size / 2)) throw new Error(`Component ${component.id} has an unrepresentable ${axis} envelope.`);
    }
    return {
      index,
      minX: component.centerM.x - component.sizeM.x / 2,
      maxX: component.centerM.x + component.sizeM.x / 2,
      minY: component.centerM.y - component.sizeM.y / 2,
      maxY: component.centerM.y + component.sizeM.y / 2,
      minZ: component.centerM.z - component.sizeM.z / 2,
      maxZ: component.centerM.z + component.sizeM.z / 2,
    };
  });

  // Sweep along X: only pairs with overlapping X intervals reach the Y/Z checks.
  // Stable index ordering keeps exported findings deterministic regardless of sort ties.
  const ordered = [...intervals].sort((a, b) => a.minX - b.minX || a.index - b.index);
  const active: typeof ordered = [];
  const results: CadOverlapCandidate[] = [];
  for (const current of ordered) {
    for (let i = active.length - 1; i >= 0; i--) {
      if (active[i].maxX - current.minX <= tolerance) active.splice(i, 1);
    }
    for (const prior of active) {
      const overlap = {
        x: Math.min(prior.maxX, current.maxX) - Math.max(prior.minX, current.minX),
        y: Math.min(prior.maxY, current.maxY) - Math.max(prior.minY, current.minY),
        z: Math.min(prior.maxZ, current.maxZ) - Math.max(prior.minZ, current.minZ),
      };
      if (overlap.x > tolerance && overlap.y > tolerance && overlap.z > tolerance) {
        const intersectionVolumeUnits3 = overlap.x * overlap.y * overlap.z;
        if (!Number.isFinite(intersectionVolumeUnits3)) throw new Error("Component envelope intersection exceeds numeric limits.");
        const first = manifest[Math.min(prior.index, current.index)];
        const second = manifest[Math.max(prior.index, current.index)];
        results.push({ firstComponentId: first.id, secondComponentId: second.id, overlap, intersectionVolumeUnits3 });
      }
    }
    active.push(current);
  }
  results.sort((a, b) => {
    const ai = manifest.findIndex((component) => component.id === a.firstComponentId);
    const bi = manifest.findIndex((component) => component.id === b.firstComponentId);
    return ai - bi || manifest.findIndex((component) => component.id === a.secondComponentId) - manifest.findIndex((component) => component.id === b.secondComponentId);
  });
  return results;
}

export type CadClearanceFinding = {
  firstComponentId: string;
  secondComponentId: string;
  status: "ENVELOPE_OVERLAP" | "ENVELOPE_CONTACT" | "CLEARANCE_BELOW_LIMIT";
  measuredGapUnits: number;
  requiredClearanceUnits: number;
  clearanceDeficitUnits: number;
};

/**
 * Conservative axis-aligned envelope clearance screening. Distances are between
 * component AABBs in authored GLB units; this is not a surface-to-surface CAD measurement.
 */
export function findCadComponentClearanceIssues(
  manifest: CadComponentRecord[],
  requiredClearanceUnits: number,
): CadClearanceFinding[] {
  if (!Number.isFinite(requiredClearanceUnits) || requiredClearanceUnits < 0 || requiredClearanceUnits > 1_000_000) {
    throw new Error("Required component clearance must be between 0 and 1000000 GLB units.");
  }
  // Reuse the strict identity and finite-envelope validation in the overlap screener.
  findCadComponentOverlaps(manifest);
  const boxes = manifest.map((component, index) => ({
    index,
    minX: component.centerM.x - component.sizeM.x / 2,
    maxX: component.centerM.x + component.sizeM.x / 2,
    minY: component.centerM.y - component.sizeM.y / 2,
    maxY: component.centerM.y + component.sizeM.y / 2,
    minZ: component.centerM.z - component.sizeM.z / 2,
    maxZ: component.centerM.z + component.sizeM.z / 2,
  }));
  const ordered = [...boxes].sort((a, b) => a.minX - b.minX || a.index - b.index);
  const active: typeof ordered = [];
  const findings: CadClearanceFinding[] = [];
  for (const current of ordered) {
    for (let i = active.length - 1; i >= 0; i--) {
      if (active[i].maxX + requiredClearanceUnits < current.minX) active.splice(i, 1);
    }
    for (const prior of active) {
      const gapX = Math.max(0, current.minX - prior.maxX, prior.minX - current.maxX);
      const gapY = Math.max(0, current.minY - prior.maxY, prior.minY - current.maxY);
      const gapZ = Math.max(0, current.minZ - prior.maxZ, prior.minZ - current.maxZ);
      const measuredGapUnits = Math.hypot(gapX, gapY, gapZ);
      if (measuredGapUnits > requiredClearanceUnits) continue;
      const overlapX = Math.min(prior.maxX, current.maxX) - Math.max(prior.minX, current.minX);
      const overlapY = Math.min(prior.maxY, current.maxY) - Math.max(prior.minY, current.minY);
      const overlapZ = Math.min(prior.maxZ, current.maxZ) - Math.max(prior.minZ, current.minZ);
      const status = overlapX > 0 && overlapY > 0 && overlapZ > 0
        ? "ENVELOPE_OVERLAP"
        : measuredGapUnits === 0
          ? "ENVELOPE_CONTACT"
          : "CLEARANCE_BELOW_LIMIT";
      const first = manifest[Math.min(prior.index, current.index)];
      const second = manifest[Math.max(prior.index, current.index)];
      findings.push({
        firstComponentId: first.id,
        secondComponentId: second.id,
        status,
        measuredGapUnits,
        requiredClearanceUnits,
        clearanceDeficitUnits: Math.max(0, requiredClearanceUnits - measuredGapUnits),
      });
    }
    active.push(current);
  }
  findings.sort((a, b) => {
    const ai = manifest.findIndex((component) => component.id === a.firstComponentId);
    const bi = manifest.findIndex((component) => component.id === b.firstComponentId);
    return ai - bi || manifest.findIndex((component) => component.id === a.secondComponentId) - manifest.findIndex((component) => component.id === b.secondComponentId);
  });
  return findings;
}


export type CadGeometryReview = {
  status: "REVIEW_REQUIRED" | "NO_SCREENING_FLAGS";
  findings: Array<{ code: string; severity: "warning"; message: string }>;
};

/** Produces transparent, deterministic screening flags; it never declares a spacecraft safe or certified. */
export function createCadGeometryReview(topology: CadTopologyReport, overlapCandidates: CadOverlapCandidate[]): CadGeometryReview {
  const findings: CadGeometryReview["findings"] = [];
  if (!topology.meshCount || !topology.triangleCount) findings.push({ code: "NO_TRIANGLE_GEOMETRY", severity: "warning", message: "No measurable triangle geometry was found." });
  if (topology.nonFiniteVertices) findings.push({ code: "NON_FINITE_VERTICES", severity: "warning", message: topology.nonFiniteVertices + " vertex coordinates are non-finite." });
  if (topology.degenerateTriangles) findings.push({ code: "DEGENERATE_TRIANGLES", severity: "warning", message: topology.degenerateTriangles + " degenerate triangles were detected." });
  if (topology.boundaryEdges) findings.push({ code: "OPEN_BOUNDARIES", severity: "warning", message: topology.boundaryEdges + " boundary edges indicate open mesh regions." });
  if (topology.nonManifoldEdges) findings.push({ code: "NON_MANIFOLD_EDGES", severity: "warning", message: topology.nonManifoldEdges + " edges are shared by more than two triangles." });
  if (overlapCandidates.length) findings.push({ code: "POTENTIAL_ENVELOPE_OVERLAPS", severity: "warning", message: overlapCandidates.length + " component pairs have intersecting axis-aligned envelopes; exact solid collision is not established." });
  return { status: findings.length ? "REVIEW_REQUIRED" : "NO_SCREENING_FLAGS", findings };
}


export type CadSectionSegment = {
  componentId: string;
  componentName: string;
  start: { x: number; y: number; z: number };
  end: { x: number; y: number; z: number };
};

/**
 * Intersect visible imported triangle meshes with a world-space plane.
 * Results are line segments in authored GLB coordinates; coplanar triangles are omitted
 * to avoid treating an entire planar face as an ambiguous section boundary.
 */
export function intersectCadSectionPlane(
  root: THREE.Object3D,
  planePoint: { x: number; y: number; z: number },
  planeNormal: { x: number; y: number; z: number },
  tolerance = 1e-7,
): CadSectionSegment[] {
  if (![planePoint.x, planePoint.y, planePoint.z, planeNormal.x, planeNormal.y, planeNormal.z].every(Number.isFinite)) {
    throw new Error('Section plane point and normal must contain finite coordinates.');
  }
  if (!Number.isFinite(tolerance) || tolerance <= 0 || tolerance > 0.01) {
    throw new Error('Section tolerance must be greater than zero and no more than 0.01 GLB units.');
  }
  const normal = new THREE.Vector3(planeNormal.x, planeNormal.y, planeNormal.z);
  if (normal.lengthSq() <= Number.EPSILON) throw new Error('Section plane normal must not be zero.');
  normal.normalize();
  const origin = new THREE.Vector3(planePoint.x, planePoint.y, planePoint.z);
  const segments: CadSectionSegment[] = [];
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !isCadObjectEffectivelyVisible(object, root)) return;
    const position = object.geometry.getAttribute('position');
    if (!position) return;
    const index = object.geometry.index;
    const available = index?.count ?? position.count;
    const start = Math.max(0, object.geometry.drawRange.start);
    const end = Math.min(available, Number.isFinite(object.geometry.drawRange.count) ? start + object.geometry.drawRange.count : available);
    const firstTriangle = Math.ceil(start / 3) * 3;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const edgeStart = new THREE.Vector3(), edgeEnd = new THREE.Vector3();
    const intersections: THREE.Vector3[] = [];
    const toleranceSquared = tolerance * tolerance;
    const addUnique = (point: THREE.Vector3) => {
      if (!intersections.some((existing) => existing.distanceToSquared(point) <= toleranceSquared)) intersections.push(point.clone());
    };
    for (let offset = firstTriangle; offset + 2 < end; offset += 3) {
      const ia = index ? index.getX(offset) : offset;
      const ib = index ? index.getX(offset + 1) : offset + 1;
      const ic = index ? index.getX(offset + 2) : offset + 2;
      a.fromBufferAttribute(position, ia).applyMatrix4(object.matrixWorld);
      b.fromBufferAttribute(position, ib).applyMatrix4(object.matrixWorld);
      c.fromBufferAttribute(position, ic).applyMatrix4(object.matrixWorld);
      if (![a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z].every(Number.isFinite)) continue;
      const vertices = [a, b, c];
      const distances = vertices.map((vertex) => normal.dot(edgeStart.copy(vertex).sub(origin)));
      if (distances.every((distance) => Math.abs(distance) <= tolerance)) continue;
      intersections.length = 0;
      for (let edge = 0; edge < 3; edge++) {
        const next = (edge + 1) % 3;
        const da = distances[edge], db = distances[next];
        if (Math.abs(da) <= tolerance) addUnique(vertices[edge]);
        if ((da < -tolerance && db > tolerance) || (da > tolerance && db < -tolerance)) {
          const ratio = da / (da - db);
          edgeStart.copy(vertices[edge]);
          edgeEnd.copy(vertices[next]);
          addUnique(edgeStart.lerp(edgeEnd, ratio));
        }
      }
      if (intersections.length < 2) continue;
      let first = intersections[0], second = intersections[1], maxDistance = first.distanceToSquared(second);
      for (let i = 0; i < intersections.length; i++) for (let j = i + 1; j < intersections.length; j++) {
        const distance = intersections[i].distanceToSquared(intersections[j]);
        if (distance > maxDistance) { maxDistance = distance; first = intersections[i]; second = intersections[j]; }
      }
      if (maxDistance <= toleranceSquared) continue;
      const componentId = typeof object.userData.cadComponentId === 'string' ? object.userData.cadComponentId : object.uuid;
      segments.push({
        componentId,
        componentName: object.name.trim() || 'Unnamed mesh',
        start: { x: first.x, y: first.y, z: first.z },
        end: { x: second.x, y: second.y, z: second.z },
      });
    }
  });
  return segments;
}

/** Stable SHA-256 fingerprint for reproducible CAD evidence. It identifies exact source bytes, not engineering correctness. */
export async function calculateCadModelSha256(glb: ArrayBuffer): Promise<string> {
  if (!(glb instanceof ArrayBuffer) || glb.byteLength === 0) throw new Error('A non-empty GLB byte buffer is required for evidence fingerprinting.');
  if (!globalThis.crypto?.subtle) throw new Error('Secure SHA-256 fingerprinting is unavailable in this browser context.');
  const digest = await globalThis.crypto.subtle.digest('SHA-256', glb);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
