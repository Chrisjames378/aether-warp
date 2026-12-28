import assert from 'node:assert/strict';
import * as THREE from 'three';
import test from 'node:test';
import {
  applyCadComponentIsolation,
  calculateCadModelSha256,
  createBlueprintSheetLayout,
  extractCadComponentManifest,
  getCadHierarchyPath,
  formatScaledEnvelope,
  projectCadMeshOrthographic,
  measureCadSurfaceArea,
  analyzeCadMeshTopology,
  measureCadEnclosedVolume,
  measureCadSurfaceCentroid,
  findCadComponentOverlaps,
  findCadComponentClearanceIssues,
  intersectCadSectionPlane,
  createCadGeometryReview,
  createCadEvidenceReview,
  metresToDrawingMillimetres,
  validateCadMetadata,
  validateCadUpload,
  validateGlbBinary,
  validateMeasuredGlbEnvelope,
  validateSpacecraftDimensions,
  verifyCadMetadataForModel,
} from '../src/utils/spacecraftCad';

test('CAD dimensions validate and reject missing, non-finite, negative and implausible values', () => {
  assert.deepEqual(validateSpacecraftDimensions({ lengthM: 142, widthM: 36, heightM: 24 }), { lengthM: 142, widthM: 36, heightM: 24 });
  for (const value of [null, {}, { lengthM: -1, widthM: 2, heightM: 3 }, { lengthM: Infinity, widthM: 2, heightM: 3 }]) {
    assert.throws(() => validateSpacecraftDimensions(value));
  }
});

test('engineering scale conversion uses physical dimensions rather than a decorative ratio label', () => {
  assert.equal(metresToDrawingMillimetres(142, 250), 568);
  assert.deepEqual(formatScaledEnvelope({ lengthM: 142, widthM: 36, heightM: 24 }, 250), {
    lengthMm: 568, widthMm: 144, heightMm: 96,
  });
  assert.throws(() => metresToDrawingMillimetres(142, 0));
});


test('blueprint SVG sheet dimensions preserve selected physical scale and custom margins', () => {
  const top = createBlueprintSheetLayout({ lengthM: 142, widthM: 36, heightM: 24 }, 'top', 250);
  assert.equal(top.modelWidthMm, 568);
  assert.equal(top.modelHeightMm, 144);
  assert.equal(top.widthMm, 618);
  assert.equal(top.heightMm, 214);
  const front = createBlueprintSheetLayout({ lengthM: 142, widthM: 36, heightM: 24 }, 'front', 100);
  assert.equal(front.modelWidthMm, 360);
  assert.equal(front.modelHeightMm, 240);
  assert.throws(() => createBlueprintSheetLayout({ lengthM: 142, widthM: 36, heightM: 24 }, 'top', 0));
  assert.throws(() => createBlueprintSheetLayout({ lengthM: 142, widthM: 36, heightM: 24 }, 'top', 250, 1));
});

test('GLB header validation rejects malformed, wrong-version and mismatched-length files', () => {
  const valid = new ArrayBuffer(12);
  const view = new DataView(valid);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, 12, true);
  assert.equal(validateGlbBinary(valid).valid, true);
  assert.equal(validateGlbBinary(new ArrayBuffer(8)).valid, false);
  view.setUint32(4, 1, true);
  assert.equal(validateGlbBinary(valid).valid, false);
  view.setUint32(4, 2, true);
  view.setUint32(8, 16, true);
  assert.equal(validateGlbBinary(valid).valid, false);
});

test('FreeCAD sidecar requires schema v2, SI units, digest, filename and coordinate frame', () => {
  const valid = {
    schemaVersion: 2, units: 'm', glbSha256: 'a'.repeat(64), glbFileName: 'ship.glb',
    coordinateFrame: 'gltf-y-up-right-handed',
    dimensions: { lengthM: 142, widthM: 36, heightM: 24 },
  };
  assert.deepEqual(validateCadMetadata(valid), {
    dimensions: { lengthM: 142, widthM: 36, heightM: 24 },
    glbSha256: 'a'.repeat(64), glbFileName: 'ship.glb',
  });
  assert.throws(() => validateCadMetadata({ ...valid, units: 'mm' }));
  assert.throws(() => validateCadMetadata({ ...valid, glbSha256: 'not-a-hash' }));
  assert.throws(() => validateCadMetadata({ ...valid, coordinateFrame: 'unknown' }));
});

test('CAD sidecar checksum and filename must match the exact selected GLB', async () => {
  const bytes = new TextEncoder().encode('exact glb bytes');
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const metadata = {
    schemaVersion: 2, units: 'm', glbSha256: hash, glbFileName: 'ship.glb',
    coordinateFrame: 'gltf-y-up-right-handed',
    dimensions: { lengthM: 142, widthM: 36, heightM: 24 },
  };
  assert.deepEqual(await verifyCadMetadataForModel(metadata, buffer, 'ship.glb'), metadata.dimensions);
  await assert.rejects(() => verifyCadMetadataForModel(metadata, buffer, 'other.glb'), /different GLB/);
  const altered = bytes.slice();
  altered[0] ^= 1;
  await assert.rejects(() => verifyCadMetadataForModel(metadata, altered.buffer, 'ship.glb'), /checksum/);
});


test('sidecar dimensions must match the measured Y-up GLB geometry envelope', () => {
  const sidecar = { lengthM: 142, widthM: 36, heightM: 24 };
  assert.deepEqual(validateMeasuredGlbEnvelope(sidecar, { x: 142.5, y: 24, z: 36 }), {
    lengthM: 142.5, widthM: 36, heightM: 24,
  });
  assert.throws(() => validateMeasuredGlbEnvelope(sidecar, { x: 142, y: 24, z: 80 }), /does not match measured GLB geometry/);
  assert.throws(() => validateMeasuredGlbEnvelope(sidecar, { x: 0, y: 24, z: 36 }), /empty or invalid measured bounding box/);
});

test('CAD upload gate accepts GLB, STL and OBJ files up to 100 MB', () => {
  assert.equal(validateCadUpload({ name: 'ship.glb', size: 1024 }).valid, true);
  assert.equal(validateCadUpload({ name: 'ship.stl', size: 1024 }).valid, true);
  assert.equal(validateCadUpload({ name: 'ship.obj', size: 1024 }).valid, true);
  assert.equal(validateCadUpload({ name: 'ship.gltf', size: 1024 }).valid, false);
  assert.equal(validateCadUpload({ name: 'ship.step', size: 1024 }).valid, false);
  assert.equal(validateCadUpload({ name: 'ship.glb', size: 0 }).valid, false);
  assert.equal(validateCadUpload({ name: 'ship.obj', size: 101 * 1024 * 1024 }).valid, false);
});


test('imported GLB component manifest reports named mesh hierarchy and measured geometry', () => {
  const root = new THREE.Group(); root.name = 'Spacecraft';
  const assembly = new THREE.Group(); assembly.name = 'Propulsion'; root.add(assembly);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 4), new THREE.MeshStandardMaterial({ name: 'Titanium' }));
  mesh.name = 'Main engine'; mesh.position.set(5, 0, 0); assembly.add(mesh);
  const manifest = extractCadComponentManifest(root);
  assert.equal(manifest.length, 1); assert.equal(manifest[0].name, 'Main engine');
  assert.equal(manifest[0].path, '"Propulsion"#0 / "Main engine"#0'); assert.equal(manifest[0].surfaceAreaUnits2, 52); assert.equal(manifest[0].vertices, 24); assert.equal(manifest[0].triangles, 12);
  assert.deepEqual(manifest[0].sizeM, { x: 2, y: 3, z: 4 }); assert.deepEqual(manifest[0].centerM, { x: 5, y: 0, z: 0 });
  assert.deepEqual(manifest[0].materials, ['Titanium']);
  mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose();
});

test('CAD hierarchy paths distinguish duplicate names and unnamed nodes deterministically', () => {
  const root = new THREE.Group();
  const duplicateA = new THREE.Group(); duplicateA.name = 'Engine';
  const duplicateB = new THREE.Group(); duplicateB.name = 'Engine';
  const unnamed = new THREE.Group();
  const first = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  const second = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  first.name = 'Nozzle'; second.name = 'Nozzle';
  duplicateA.add(first); duplicateB.add(second); unnamed.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
  root.add(duplicateA, duplicateB, unnamed);
  assert.equal(getCadHierarchyPath(first, root), '"Engine"#0 / "Nozzle"#0');
  assert.equal(getCadHierarchyPath(second, root), '"Engine"#1 / "Nozzle"#0');
  const unnamedMesh = unnamed.children[0];
  assert.equal(getCadHierarchyPath(unnamedMesh, root), '"unnamed"#2 / "unnamed"#0');
  const manifest = extractCadComponentManifest(root);
  assert.equal(new Set(manifest.map((item) => item.path)).size, 3);
  const cloned = root.clone(true);
  const clonedFirst = cloned.getObjectByName('Nozzle');
  assert.ok(clonedFirst);
  assert.equal(getCadHierarchyPath(clonedFirst, cloned), getCadHierarchyPath(first, root));
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    }
  });
});

test('component manifest excludes meshes hidden directly or through a parent group', () => {
  const root = new THREE.Group();
  const visible = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  visible.name = 'Visible';
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  hidden.name = 'Hidden';
  const hiddenGroup = new THREE.Group();
  hiddenGroup.visible = false;
  const nested = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), new THREE.MeshBasicMaterial());
  nested.name = 'Nested hidden';
  hiddenGroup.add(nested);
  const directlyHidden = new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), new THREE.MeshBasicMaterial());
  directlyHidden.name = 'Directly hidden';
  directlyHidden.visible = false;
  root.add(visible, hidden, hiddenGroup, directlyHidden);
  const manifest = extractCadComponentManifest(root);
  assert.deepEqual(manifest.map((component) => component.name), ['Visible', 'Hidden']);
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    }
  });
});

test('component isolation uses exact mesh identity and restores the complete assembly', () => {
  const root = new THREE.Group();
  const first = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  const emptyGeometry = new THREE.BufferGeometry();
  const empty = new THREE.Mesh(emptyGeometry, new THREE.MeshBasicMaterial());
  const second = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  root.add(first, empty, second);
  const manifest = extractCadComponentManifest(root);
  assert.equal(manifest.length, 2);
  applyCadComponentIsolation(root, manifest, manifest[1].id);
  assert.equal(first.visible, false);
  assert.equal(empty.visible, false);
  assert.equal(second.visible, true);
  applyCadComponentIsolation(root, manifest, null);
  assert.equal(first.visible, true);
  assert.equal(empty.visible, true);
  assert.equal(second.visible, true);
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    }
  });
});

test('orthographic projection derives transformed mesh hulls for all three views', () => {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 4, 6), new THREE.MeshBasicMaterial());
  mesh.position.set(3, 5, 7);
  root.add(mesh);
  const top = projectCadMeshOrthographic(root, 'top');
  const side = projectCadMeshOrthographic(root, 'side');
  const front = projectCadMeshOrthographic(root, 'front');
  assert.ok(top && side && front);
  assert.deepEqual([top.bounds.maxX - top.bounds.minX, top.bounds.maxY - top.bounds.minY], [2, 6]);
  assert.deepEqual([side.bounds.maxX - side.bounds.minX, side.bounds.maxY - side.bounds.minY], [2, 4]);
  assert.deepEqual([front.bounds.maxX - front.bounds.minX, front.bounds.maxY - front.bounds.minY], [6, 4]);
  assert.equal(projectCadMeshOrthographic(new THREE.Group(), 'top'), null);
  mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose();
});

test('engineering pre-review flags missing mesh and component metadata', () => {
  const empty = createCadEvidenceReview([]);
  assert.equal(empty.status, 'BLOCKED');
  const root = new THREE.Group();
  const incompleteGeometry = new THREE.BufferGeometry(); incompleteGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  root.add(new THREE.Mesh(incompleteGeometry, new THREE.MeshBasicMaterial()));
  const review = createCadEvidenceReview(extractCadComponentManifest(root));
  assert.ok(review.findings.some((finding) => finding.code === 'UNNAMED_COMPONENT'));
  assert.ok(review.findings.some((finding) => finding.code === 'NO_TRIANGLES'));
  assert.match(review.disclaimer, /No load, fatigue, thermal/);
});

test('mesh surface area accounts for world transforms and ignores hidden meshes', () => {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 4), new THREE.MeshBasicMaterial());
  mesh.scale.set(2, 1, 1);
  root.add(mesh);
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  hidden.visible = false; root.add(hidden);
  assert.equal(measureCadSurfaceArea(root), 80);
  mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose();
  hidden.geometry.dispose(); (hidden.material as THREE.Material).dispose();
});


test("closed box topology yields a volume and open triangles are rejected", () => {
  const root = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial()); root.add(box);
  const topology = analyzeCadMeshTopology(root);
  assert.equal(topology.closedMeshCount, 1);
  assert.equal(topology.boundaryEdges, 0);
  assert.equal(measureCadEnclosedVolume(root), 8);
  const open = new THREE.BufferGeometry();
  open.setAttribute("position", new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0], 3));
  const tri = new THREE.Mesh(open, new THREE.MeshBasicMaterial()); root.add(tri);
  assert.equal(analyzeCadMeshTopology(root).boundaryEdges, 3);
  assert.equal(measureCadEnclosedVolume(root), null);
  const centroid = measureCadSurfaceCentroid(box);
  assert.ok(centroid && Math.abs(centroid.x) < 1e-9);
  box.geometry.dispose(); (box.material as THREE.Material).dispose(); open.dispose(); (tri.material as THREE.Material).dispose();
});


test("component overlap broad phase flags only positive three-axis intersections", () => {
  const base = { meshUuid: "m", name: "part", path: "part", vertices: 8, triangles: 12, sizeM: { x: 2, y: 2, z: 2 }, centerM: { x: 0, y: 0, z: 0 }, surfaceAreaUnits2: 24, materials: [] };
  const result = findCadComponentOverlaps([
    { ...base, id: "a" },
    { ...base, id: "b", centerM: { x: 1, y: 0, z: 0 } },
    { ...base, id: "c", centerM: { x: 3, y: 0, z: 0 } },
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].intersectionVolumeUnits3, 4);
  assert.throws(() => findCadComponentOverlaps([], -1));
});


test("component envelope screening rejects malformed, duplicate and non-finite component records", () => {
  const base = { meshUuid: "m", name: "part", path: "part", vertices: 8, triangles: 12, sizeM: { x: 2, y: 2, z: 2 }, centerM: { x: 0, y: 0, z: 0 }, surfaceAreaUnits2: 24, materials: [] };
  assert.throws(() => findCadComponentOverlaps(null as unknown as []), /array/);
  assert.throws(() => findCadComponentOverlaps([{ ...base, id: " " }]), /stable ID/);
  assert.throws(() => findCadComponentOverlaps([{ ...base, id: "same" }, { ...base, id: "same" }]), /Duplicate component ID/);
  assert.throws(() => findCadComponentOverlaps([{ ...base, id: "bad", sizeM: { x: 0, y: 1, z: 1 } }]), /envelope size/);
  assert.throws(() => findCadComponentOverlaps([{ ...base, id: "bad", centerM: { x: Number.NaN, y: 0, z: 0 } }]), /envelope centre/);
  assert.throws(() => findCadComponentOverlaps([{ ...base, id: "bad", sizeM: { x: Number.MAX_VALUE, y: 1, z: 1 }, centerM: { x: Number.MAX_VALUE, y: 0, z: 0 } }]), /unrepresentable/);
});

test("topology screening rejects non-finite vertex coordinates for volume", () => {
  const root = new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0], 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  mesh.geometry.getAttribute("position").setX(0, Number.NaN);
  root.add(mesh);
  const report = analyzeCadMeshTopology(root);
  assert.equal(report.nonFiniteVertices, 1);
  assert.equal(measureCadEnclosedVolume(root), null);
  geometry.dispose(); (mesh.material as THREE.Material).dispose();
});


test("geometry review emits explainable flags without claiming engineering certification", () => {
  const review = createCadGeometryReview({
    meshCount: 2, triangleCount: 20, degenerateTriangles: 1, nonFiniteVertices: 0,
    boundaryEdges: 4, nonManifoldEdges: 0, closedMeshCount: 1,
  }, [{
    firstComponentId: "a", secondComponentId: "b",
    overlap: { x: 1, y: 1, z: 1 }, intersectionVolumeUnits3: 1,
  }]);
  assert.equal(review.status, "REVIEW_REQUIRED");
  assert.deepEqual(review.findings.map((finding) => finding.code), ["DEGENERATE_TRIANGLES", "OPEN_BOUNDARIES", "POTENTIAL_ENVELOPE_OVERLAPS"]);
  assert.equal(createCadGeometryReview({
    meshCount: 1, triangleCount: 12, degenerateTriangles: 0, nonFiniteVertices: 0,
    boundaryEdges: 0, nonManifoldEdges: 0, closedMeshCount: 1,
  }, []).status, "NO_SCREENING_FLAGS");
});


test('CAD evidence fingerprint is stable and changes when source bytes change', async () => {
  const first = new TextEncoder().encode('spacecraft-model-a');
  const second = new TextEncoder().encode('spacecraft-model-b');
  const firstBuffer = first.buffer.slice(first.byteOffset, first.byteOffset + first.byteLength);
  const secondBuffer = second.buffer.slice(second.byteOffset, second.byteOffset + second.byteLength);
  const digest = await calculateCadModelSha256(firstBuffer);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(await calculateCadModelSha256(firstBuffer), digest);
  assert.notEqual(await calculateCadModelSha256(secondBuffer), digest);
  await assert.rejects(() => calculateCadModelSha256(new ArrayBuffer(0)), /non-empty/);
});


test('all CAD geometry metrics and projections ignore meshes hidden by ancestor groups', () => {
  const root = new THREE.Group();
  const visible = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  visible.name = 'Visible';
  const hiddenGroup = new THREE.Group();
  hiddenGroup.visible = false;
  const hidden = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 8), new THREE.MeshBasicMaterial());
  hidden.name = 'Hidden through parent';
  hiddenGroup.add(hidden);
  root.add(visible, hiddenGroup);
  const topology = analyzeCadMeshTopology(root);
  assert.equal(topology.meshCount, 1);
  assert.equal(topology.triangleCount, 12);
  assert.equal(measureCadSurfaceArea(root), 24);
  assert.equal(measureCadEnclosedVolume(root), 8);
  assert.deepEqual(measureCadSurfaceCentroid(root), { x: 0, y: 0, z: 0 });
  assert.deepEqual(extractCadComponentManifest(root).map((item) => item.name), ['Visible']);
  const projection = projectCadMeshOrthographic(root, 'top');
  assert.ok(projection);
  assert.equal(projection.bounds.maxX - projection.bounds.minX, 2);
  assert.equal(projection.bounds.maxY - projection.bounds.minY, 2);
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    }
  });
});


test("sweep-and-prune envelope screening preserves stable pair ordering and excludes face contact", () => {
  const base = { meshUuid: "m", name: "part", path: "part", vertices: 8, triangles: 12, sizeM: { x: 2, y: 2, z: 2 }, centerM: { x: 0, y: 0, z: 0 }, surfaceAreaUnits2: 24, materials: [] };
  const manifest = [
    { ...base, id: "a", centerM: { x: 0, y: 0, z: 0 } },
    { ...base, id: "b", centerM: { x: 1, y: 0, z: 0 } },
    { ...base, id: "c", centerM: { x: 0.5, y: 0, z: 0 } },
    { ...base, id: "d", centerM: { x: 4, y: 0, z: 0 } },
    { ...base, id: "touching", centerM: { x: 6, y: 0, z: 0 } },
  ];
  const overlaps = findCadComponentOverlaps(manifest);
  assert.deepEqual(overlaps.map(({ firstComponentId, secondComponentId }) => [firstComponentId, secondComponentId]), [
    ["a", "b"], ["a", "c"], ["b", "c"],
  ]);
  assert.ok(overlaps.every((candidate) => candidate.intersectionVolumeUnits3 > 0));
  assert.deepEqual(findCadComponentOverlaps(manifest), overlaps);
});


test("component clearance screening distinguishes overlap, contact and sub-limit gaps", () => {
  const base = { meshUuid: "m", name: "part", path: "part", vertices: 8, triangles: 12, sizeM: { x: 2, y: 2, z: 2 }, centerM: { x: 0, y: 0, z: 0 }, surfaceAreaUnits2: 24, materials: [] };
  const manifest = [
    { ...base, id: "overlap", centerM: { x: 0, y: 0, z: 0 } },
    { ...base, id: "contact", centerM: { x: 2, y: 0, z: 0 } },
    { ...base, id: "near", centerM: { x: 4.5, y: 0, z: 0 } },
    { ...base, id: "clear", centerM: { x: 9, y: 0, z: 0 } },
  ];
  const findings = findCadComponentClearanceIssues(manifest, 1);
  assert.deepEqual(findings.map((item) => [item.firstComponentId, item.secondComponentId, item.status, item.measuredGapUnits]), [
    ["overlap", "contact", "ENVELOPE_CONTACT", 0],
    ["contact", "near", "CLEARANCE_BELOW_LIMIT", 0.5],
  ]);
  assert.equal(findings[1].clearanceDeficitUnits, 0.5);
  assert.deepEqual(findCadComponentClearanceIssues(manifest, 0).map((item) => item.status), ["ENVELOPE_CONTACT"]);
  assert.throws(() => findCadComponentClearanceIssues(manifest, -1), /clearance/);
});


test('section-plane intersection extracts world-space segments from visible imported triangles', () => {
  const root = new THREE.Group();
  const assembly = new THREE.Group();
  assembly.name = 'Hull';
  assembly.position.set(3, 0, 0);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  mesh.name = 'Pressure shell';
  mesh.userData.cadComponentId = 'hull-shell';
  assembly.add(mesh);
  root.add(assembly);
  const segments = intersectCadSectionPlane(root, { x: 3, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  assert.ok(segments.length >= 4);
  assert.ok(segments.every((segment) => segment.componentId === 'hull-shell' && segment.componentName === 'Pressure shell'));
  assert.ok(segments.every((segment) => Math.abs(segment.start.x - 3) < 1e-7 && Math.abs(segment.end.x - 3) < 1e-7));
  assert.ok(segments.every((segment) => [segment.start.x, segment.start.y, segment.start.z, segment.end.x, segment.end.y, segment.end.z].every(Number.isFinite)));
  assert.equal(intersectCadSectionPlane(root, { x: 8, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }).length, 0);
  mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose();
});

test('section-plane intersection respects effective visibility and rejects invalid planes', () => {
  const root = new THREE.Group();
  const hiddenGroup = new THREE.Group();
  hiddenGroup.visible = false;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial());
  hiddenGroup.add(mesh);
  root.add(hiddenGroup);
  assert.deepEqual(intersectCadSectionPlane(root, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), []);
  assert.throws(() => intersectCadSectionPlane(root, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }), /normal/);
  assert.throws(() => intersectCadSectionPlane(root, { x: Number.NaN, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), /finite/);
  assert.throws(() => intersectCadSectionPlane(root, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 0), /tolerance/);
  mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose();
});
