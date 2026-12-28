import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { applyCadComponentIsolation, createBlueprintSheetLayout, createCadEvidenceReview, extractCadComponentManifest, getCadHierarchyPath, isCadObjectEffectivelyVisible, projectCadMeshOrthographic, measureCadSurfaceArea, analyzeCadMeshTopology, measureCadEnclosedVolume, measureCadSurfaceCentroid, calculateCadModelSha256, findCadComponentOverlaps, findCadComponentClearanceIssues, intersectCadSectionPlane, createCadGeometryReview, validateCadUpload, validateGlbBinary, validateMeasuredGlbEnvelope, verifyCadMetadataForModel } from '../utils/spacecraftCad';
import { Download, Layers, Move3D, RotateCcw, Ruler, X } from 'lucide-react';
import { AEGIS_YARD_FLEET } from '../shared/aegisYardFleet';
import { centerCadInteriorBounds, transformCadInteriorBounds, findCadInteriorRoute, resolveCadInteriorRooms, resolveCadInteriorRoomVisibility, resolveCadInteriorDeckVisibility, resolveCadInteriorPortals, validateCadInteriorMetadata, verifyCadInteriorModelBinding, type CadInteriorMetadata } from '../utils/spacecraftInterior';
import { runSpatialPreflight, validateSpatialPreflightManifest, verifySpatialModelBinding, type SpatialMeshGeometryEvidence, type SpatialPreflightResult } from '../utils/spacecraftSpatialPreflight';
import { analyzeCadTriangleGeometry } from '../utils/spacecraftTriangleGeometry';
import { measureRectangularPortalAperture } from '../utils/portalApertureGeometry';
import { evaluateSweptCorridors, validateSweptCorridorManifest, verifySweptCorridorModelBinding, type SweptCorridorMeshEvidence, type SweptCorridorRouteResult } from '../utils/sweptCorridorManifest';
import { SpacecraftEngineeringWorkbench } from './SpacecraftEngineeringWorkbench';
import { FleetCadAssociationPanel } from './FleetCadAssociationPanel';

type ViewMode = 'exterior' | 'interior' | 'cutaway' | 'exploded' | 'section';
type Deck = 'bridge' | 'habitation' | 'engineering' | 'cargo';
type Drawing = 'top' | 'side' | 'front';
const SCALES = [100, 250, 500, 1000];
// Explicit nominal concept envelope used only until a verified FreeCAD sidecar is loaded.
const LENGTH = 142;
const WIDTH = 36;
const HEIGHT = 24;

export function SpacecraftDesignStudio({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const mount = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<ViewMode>('exterior');
  const [deck, setDeck] = useState<Deck>('bridge');
  const [drawing, setDrawing] = useState<Drawing>('top');
  const [scale, setScale] = useState(250);
  const [blueprints, setBlueprints] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);
  const [firstPerson, setFirstPerson] = useState(false);
  const [graphicsError, setGraphicsError] = useState('');
  const [modelData, setModelData] = useState<ArrayBuffer | null>(null);
  const [modelName, setModelName] = useState('');
  const [sourceCadName, setSourceCadName] = useState('');
  const [sourceCadFormat, setSourceCadFormat] = useState<'glb' | 'stl' | 'obj' | ''>('');
  const [importError, setImportError] = useState('');
  const [dimensions, setDimensions] = useState({ lengthM: LENGTH, widthM: WIDTH, heightM: HEIGHT });
  const [selectedAegisVesselId, setSelectedAegisVesselId] = useState('');
  const selectedAegisVessel = AEGIS_YARD_FLEET.find((vessel) => vessel.id === selectedAegisVesselId) ?? null;
  const [componentManifest, setComponentManifest] = useState<ReturnType<typeof extractCadComponentManifest>>([]);
  const [interiorMetadata, setInteriorMetadata] = useState<CadInteriorMetadata | null>(null);
  const [spatialPreflight, setSpatialPreflight] = useState<SpatialPreflightResult | null>(null);
  const [sweptCorridorResults, setSweptCorridorResults] = useState<SweptCorridorRouteResult[] | null>(null);
  const [interiorRouteFromId, setInteriorRouteFromId] = useState('');
  const [interiorRouteToId, setInteriorRouteToId] = useState('');
  const [focusedInteriorRoomId, setFocusedInteriorRoomId] = useState('');
  const [focusedInteriorDeckId, setFocusedInteriorDeckId] = useState('');
  const [isolatedComponentId, setIsolatedComponentId] = useState<string | null>(null);
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [dimensionSource, setDimensionSource] = useState<'nominal' | 'geometry-verified FreeCAD metadata'>('nominal');
  const [blueprintProjections, setBlueprintProjections] = useState<Record<Drawing, ReturnType<typeof projectCadMeshOrthographic>>>({ top: null, side: null, front: null });
  const [geometryMetrics, setGeometryMetrics] = useState<{ topology: ReturnType<typeof analyzeCadMeshTopology>; enclosedVolumeUnits3: number | null; surfaceCentroid: ReturnType<typeof measureCadSurfaceCentroid>; overlapCandidates: ReturnType<typeof findCadComponentOverlaps>; review: ReturnType<typeof createCadGeometryReview> } | null>(null);
  const [clearanceThreshold, setClearanceThreshold] = useState('');
  const [sectionPosition, setSectionPosition] = useState(0);
  const [sectionAxis, setSectionAxis] = useState<'x' | 'y' | 'z'>('x');
  const [sectionRevision, setSectionRevision] = useState(0);
  const [sectionSegmentCount, setSectionSegmentCount] = useState(0);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sectionVisualRef = useRef<THREE.Group | null>(null);
  const sectionRootRef = useRef<THREE.Object3D | null>(null);
  const sectionHalfExtentsRef = useRef({ x: 1, y: 1, z: 1 });

  useEffect(() => {
    if (!isOpen || blueprints || !mount.current) return;
    const host = mount.current;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setGraphicsError('WebGL is unavailable. Use the blueprint tab or try a browser with hardware acceleration.');
      return;
    }
    setGraphicsError('');
    rendererRef.current = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(host.clientWidth || 700, host.clientHeight || 520);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050b15);
    scene.add(new THREE.HemisphereLight(0xbbeaff, 0x142033, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(14, 20, 12);
    scene.add(key);
    const rim = new THREE.PointLight(0x12bce8, 35, 80);
    rim.position.set(-12, 8, -12);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(42, (host.clientWidth || 700) / (host.clientHeight || 520), 0.1, 300);
    camera.position.set(25, 18, 32);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 7;
    controls.maxDistance = 95;

    const grid = new THREE.GridHelper(100, 40, 0x17415b, 0x10263a);
    grid.position.y = -8;
    scene.add(grid);
    const exterior = new THREE.Group();
    const interior = new THREE.Group();
    const exploded = new THREE.Group();
    scene.add(exterior, interior, exploded);
    const importedRoot = new THREE.Group();
    scene.add(importedRoot);
    const sectionVisual = new THREE.Group();
    sectionVisual.visible = mode === 'section';
    scene.add(sectionVisual);
    sectionVisualRef.current = sectionVisual;
    sectionRootRef.current = null;
    let selectionHelper: THREE.BoxHelper | null = null;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const selectOnPointer = (event: PointerEvent) => {
      if (!modelData || !importedRoot.visible) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(importedRoot, true).find((entry) => entry.object instanceof THREE.Mesh);
      const mesh = hit?.object as THREE.Mesh | undefined;
      setSelectedComponentId(mesh && typeof mesh.userData.cadComponentId === 'string' ? mesh.userData.cadComponentId : null);
    };
    renderer.domElement.addEventListener('pointerup', selectOnPointer);

    if (modelData) {
      const loader = new GLTFLoader();
      loader.parse(modelData, '', (gltf) => {
        importedRoot.add(gltf.scene);
        gltf.scene.updateMatrixWorld(true);
        const manifest = extractCadComponentManifest(gltf.scene);
        setComponentManifest(manifest);
        const topology = analyzeCadMeshTopology(gltf.scene);
        const overlapCandidates = findCadComponentOverlaps(manifest);
        setGeometryMetrics({ topology, enclosedVolumeUnits3: measureCadEnclosedVolume(gltf.scene), surfaceCentroid: measureCadSurfaceCentroid(gltf.scene), overlapCandidates, review: createCadGeometryReview(topology, overlapCandidates) });
        gltf.scene.traverse((object) => { if (object instanceof THREE.Mesh) object.userData.cadComponentId = manifest.find((part) => part.meshUuid === object.uuid)?.id ?? null; });
        applyCadComponentIsolation(gltf.scene, manifest, isolatedComponentId);
        // Measure and recenter the complete assembly before applying any room/deck
        // visibility filters; otherwise a focused subset corrupts the model origin.
        const bounds = new THREE.Box3().setFromObject(gltf.scene);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        const authoredSceneMatrix = gltf.scene.matrixWorld.clone();
        let focusedBounds: THREE.Box3 | null = null;
        if (interiorMetadata) {
          const focusedRoom = interiorMetadata.rooms.find((room) => room.id === focusedInteriorRoomId);
          const focusedDeck = interiorMetadata.decks.find((deck) => deck.id === focusedInteriorDeckId);
          const focusRooms = focusedRoom ? [focusedRoom] : focusedDeck ? interiorMetadata.rooms.filter((room) => room.deckId === focusedDeck.id) : [];
          for (const room of focusRooms) {
            const worldBounds = transformCadInteriorBounds(room.walkableBounds, authoredSceneMatrix.elements);
            const centered = centerCadInteriorBounds(worldBounds, center);
            const roomBox = new THREE.Box3(
              new THREE.Vector3(centered.min.x, centered.min.y, centered.min.z),
              new THREE.Vector3(centered.max.x, centered.max.y, centered.max.z),
            );
            if (!focusedBounds) focusedBounds = roomBox;
            else focusedBounds.union(roomBox);
          }
        }
        gltf.scene.position.sub(center);
        gltf.scene.updateMatrixWorld(true);
        const visibility = interiorMetadata && focusedInteriorRoomId
          ? resolveCadInteriorRoomVisibility(interiorMetadata, focusedInteriorRoomId, manifest)
          : interiorMetadata && focusedInteriorDeckId
            ? resolveCadInteriorDeckVisibility(interiorMetadata, focusedInteriorDeckId, manifest)
            : null;
        if (visibility) {
          const hiddenPaths = new Set(visibility.hiddenMeshPaths);
          const visiblePaths = new Set(visibility.visibleMeshPaths);
          gltf.scene.traverse((object) => {
            if (!(object instanceof THREE.Mesh)) return;
            const component = manifest.find((part) => part.meshUuid === object.uuid);
            if (!component) return;
            if (hiddenPaths.has(component.path)) object.visible = false;
            else if (visiblePaths.has(component.path)) object.visible = true;
          });
        }
        sectionRootRef.current = gltf.scene;
        sectionHalfExtentsRef.current = { x: Math.max(size.x / 2, 1e-6), y: Math.max(size.y / 2, 1e-6), z: Math.max(size.z / 2, 1e-6) };
        setSectionRevision((revision) => revision + 1);
        setBlueprintProjections({ top: projectCadMeshOrthographic(gltf.scene, 'top'), side: projectCadMeshOrthographic(gltf.scene, 'side'), front: projectCadMeshOrthographic(gltf.scene, 'front') });
        if (selectedComponentId) {
          const selectedMesh = gltf.scene.getObjectByProperty('uuid', manifest.find((part) => part.id === selectedComponentId)?.meshUuid ?? '');
          if (selectedMesh instanceof THREE.Mesh) { selectionHelper = new THREE.BoxHelper(selectedMesh, 0x38d9ff); scene.add(selectionHelper); }
        }
        const maxDimension = Math.max(size.x, size.y, size.z, 1);
        let cameraTarget = new THREE.Vector3(0, 0, 0);
        let cameraExtent = maxDimension;
        if (focusedBounds) {
          cameraTarget = focusedBounds.getCenter(new THREE.Vector3());
          const focusSize = focusedBounds.getSize(new THREE.Vector3());
          cameraExtent = Math.max(focusSize.x, focusSize.y, focusSize.z, 1);
        }
        camera.position.set(cameraTarget.x + cameraExtent * 1.8, cameraTarget.y + cameraExtent * 1.1, cameraTarget.z + cameraExtent * 2.1);
        controls.target.copy(cameraTarget);
        controls.maxDistance = maxDimension * 8;
        controls.minDistance = Math.max(maxDimension * 0.015, 0.1);
        controls.update();
      }, (error) => { setComponentManifest([]); setSelectedComponentId(null); setImportError(error instanceof Error ? error.message : 'The GLB could not be parsed.'); });
    }
    const metal = new THREE.MeshStandardMaterial({ color: 0x91a6b8, metalness: 0.8, roughness: 0.25 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a2b3e, metalness: 0.6, roughness: 0.4 });
    const cyan = new THREE.MeshStandardMaterial({ color: 0x19c6e8, emissive: 0x087a9c, emissiveIntensity: 1.3 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x16445d, emissive: 0x062c43, transparent: true, opacity: mode === 'cutaway' ? 0.16 : 0.6, side: THREE.DoubleSide });
    const room = new THREE.MeshStandardMaterial({ color: 0x294257, metalness: 0.25, roughness: 0.65 });
    const add = (group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, pos: [number, number, number], rot: [number, number, number] = [0, 0, 0]) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...pos); mesh.rotation.set(...rot); group.add(mesh); return mesh;
    };

    add(exterior, new THREE.CylinderGeometry(2.5, 3.1, 15, 32), metal, [0, 0, 0], [Math.PI / 2, 0, 0]);
    add(exterior, new THREE.ConeGeometry(3.1, 8, 32), dark, [0, 0, 11], [-Math.PI / 2, 0, 0]);
    add(exterior, new THREE.CylinderGeometry(3.4, 2.1, 8, 32, 1, true), dark, [0, 0, -11], [Math.PI / 2, 0, 0]);
    add(exterior, new THREE.BoxGeometry(22, 0.7, 7), dark, [0, -0.2, -1]);
    add(exterior, new THREE.SphereGeometry(2.3, 24, 16), glass, [0, 2.4, 7]);
    for (const z of [-8, -3, 3, 8]) add(exterior, new THREE.TorusGeometry(7.5 + (z === 3 ? 1 : 0), 0.32, 12, 64), cyan, [0, 0, z], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 4; i++) add(exterior, new THREE.BoxGeometry(0.5, 8, 20), metal, [0, 0, -2], [0, 0, i * Math.PI / 2]);
    add(exterior, new THREE.CylinderGeometry(4.2, 4.2, 22, 48, 1, true), glass, [0, 0, 0], [Math.PI / 2, 0, 0]);

    // Walkable interior volume: connected decks, corridor, crew modules and systems bay.
    for (const y of [-3.2, -0.2, 2.8]) add(interior, new THREE.BoxGeometry(5.8, 0.22, 23), metal, [0, y, 0]);
    add(interior, new THREE.BoxGeometry(1.1, 0.18, 25), cyan, [0, 1.25, 0]);
    for (const z of [-8, -3, 3, 8]) for (const side of [-1, 1]) {
      add(interior, new THREE.BoxGeometry(1.8, 2.1, 2.6), room, [side * 1.9, 1.2, z]);
      add(interior, new THREE.BoxGeometry(1.8, 2.1, 2.6), room, [side * 1.9, -1.8, z]);
    }
    add(interior, new THREE.BoxGeometry(4.3, 2, 3.4), glass, [0, 2.1, 10.2]);
    add(interior, new THREE.BoxGeometry(4.6, 2.3, 5), dark, [0, -2, -10]);
    add(interior, new THREE.CylinderGeometry(1.25, 1.25, 3, 24), cyan, [0, 0, -5], [Math.PI / 2, 0, 0]);

    add(exploded, new THREE.CylinderGeometry(2.5, 3.1, 15, 32), metal, [0, 0, 0], [Math.PI / 2, 0, 0]);
    add(exploded, new THREE.ConeGeometry(3.1, 8, 32), dark, [0, 0, 20], [-Math.PI / 2, 0, 0]);
    add(exploded, new THREE.CylinderGeometry(3.4, 2.1, 8, 32, 1, true), cyan, [0, 0, -20], [Math.PI / 2, 0, 0]);
    add(exploded, new THREE.TorusGeometry(8, 0.4, 12, 64), cyan, [0, 0, 10], [Math.PI / 2, 0, 0]);
    add(exploded, new THREE.TorusGeometry(8, 0.4, 12, 64), cyan, [0, 0, -10], [Math.PI / 2, 0, 0]);
    add(exploded, new THREE.BoxGeometry(22, 0.7, 7), metal, [0, -10, 0]);

    exterior.visible = !modelData && (mode === 'exterior' || mode === 'cutaway');
    interior.visible = !modelData && (mode === 'interior' || mode === 'cutaway');
    exploded.visible = !modelData && mode === 'exploded';
    importedRoot.visible = Boolean(modelData) && mode !== 'exploded';
    if (mode === 'interior') {
      const deckY = deck === 'bridge' ? 2.5 : deck === 'habitation' ? -0.2 : deck === 'engineering' ? -2.5 : -1.2;
      camera.position.set(0, deckY + 1.05, 10);
      controls.target.set(0, deckY + 1.05, 0);
      controls.update();
    }
    let raf = 0;
    let disposed = false;
    const pressed = new Set<string>();
    const clock = new THREE.Clock();
    const movementKeys = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName ?? '')) return;
      const keyName = event.key.toLowerCase();
      if (mode === 'interior' && firstPerson && movementKeys.has(keyName)) {
        event.preventDefault();
        pressed.add(keyName);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => pressed.delete(event.key.toLowerCase());
    const onBlur = () => pressed.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    const resize = () => {
      if (!host.clientWidth || !host.clientHeight) return;
      camera.aspect = host.clientWidth / host.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(host.clientWidth, host.clientHeight);
    };
    const observer = new ResizeObserver(resize); observer.observe(host);
    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      if (autoRotate) exterior.rotation.y += 0.0025;
      if (mode === 'interior' && firstPerson && pressed.size) {
        const forward = camera.getWorldDirection(new THREE.Vector3());
        forward.y = 0;
        forward.normalize();
        const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
        const movement = new THREE.Vector3();
        if (pressed.has('w') || pressed.has('arrowup')) movement.add(forward);
        if (pressed.has('s') || pressed.has('arrowdown')) movement.sub(forward);
        if (pressed.has('d') || pressed.has('arrowright')) movement.add(right);
        if (pressed.has('a') || pressed.has('arrowleft')) movement.sub(right);
        if (movement.lengthSq() > 0) {
          movement.normalize().multiplyScalar(4.2 * delta);
          const nextX = THREE.MathUtils.clamp(camera.position.x + movement.x, -0.72, 0.72);
          const nextZ = THREE.MathUtils.clamp(camera.position.z + movement.z, -10.5, 10.5);
          const applied = new THREE.Vector3(nextX - camera.position.x, 0, nextZ - camera.position.z);
          camera.position.add(applied);
          controls.target.add(applied);
        }
      }
      controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      disposed = true; cancelAnimationFrame(raf); observer.disconnect(); controls.dispose();
      sectionVisual.children.forEach((child) => {
        if (child instanceof THREE.LineSegments) {
          child.geometry.dispose();
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach((material) => material.dispose());
        }
      });
      sectionVisual.clear();
      if (rendererRef.current === renderer) rendererRef.current = null;
      if (sectionVisualRef.current === sectionVisual) sectionVisualRef.current = null;
      sectionRootRef.current = null;
      if (selectionHelper) { selectionHelper.geometry.dispose(); const helperMaterial = selectionHelper.material; if (Array.isArray(helperMaterial)) helperMaterial.forEach((m) => m.dispose()); else helperMaterial.dispose(); scene.remove(selectionHelper); }
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
  }, [isOpen, blueprints, mode, deck, autoRotate, modelData, firstPerson, isolatedComponentId, selectedComponentId, focusedInteriorRoomId, focusedInteriorDeckId, interiorMetadata]);

  useEffect(() => {
    const visual = sectionVisualRef.current;
    if (!visual) return;
    visual.children.forEach((child) => {
      if (child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => material.dispose());
      }
    });
    visual.clear();
    visual.visible = mode === 'section';
    const root = sectionRootRef.current;
    const renderer = rendererRef.current;
    if (renderer) renderer.localClippingEnabled = mode === 'section';
    const planeNormal = new THREE.Vector3(sectionAxis === 'x' ? 1 : 0, sectionAxis === 'y' ? 1 : 0, sectionAxis === 'z' ? 1 : 0);
    const planeCoordinate = sectionPosition * sectionHalfExtentsRef.current[sectionAxis];
    const clippingPlane = new THREE.Plane(planeNormal, -planeCoordinate);
    if (root) root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => {
        material.clippingPlanes = mode === 'section' ? [clippingPlane] : null;
        material.clipShadows = mode === 'section';
        material.needsUpdate = true;
      });
    });
    if (mode !== 'section' || !root) { setSectionSegmentCount(0); return; }
    const planePoint = new THREE.Vector3();
    planePoint[sectionAxis] = planeCoordinate;
    const segments = intersectCadSectionPlane(root, planePoint, planeNormal);
    const coordinates = segments.flatMap((segment) => [segment.start.x, segment.start.y, segment.start.z, segment.end.x, segment.end.y, segment.end.z]);
    if (coordinates.length) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(coordinates, 3));
      visual.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0x55e8ff, depthTest: false, transparent: true, opacity: 0.95 })));
    }
    setSectionSegmentCount(segments.length);
  }, [mode, sectionAxis, sectionPosition, sectionRevision, modelData]);

  const interiorRoomResolutions = useMemo(() => interiorMetadata ? resolveCadInteriorRooms(interiorMetadata, componentManifest) : [], [interiorMetadata, componentManifest]);
  const interiorPortalResolutions = useMemo(() => interiorMetadata ? resolveCadInteriorPortals(interiorMetadata, componentManifest) : [], [interiorMetadata, componentManifest]);
  const routeFromId = interiorRouteFromId || interiorMetadata?.rooms[0]?.id || '';
  const routeToId = interiorRouteToId || interiorMetadata?.rooms.find((room) => room.id !== routeFromId)?.id || routeFromId;
  const logicalInteriorRoute = useMemo(() => interiorMetadata && routeFromId && routeToId ? findCadInteriorRoute(interiorMetadata, routeFromId, routeToId, interiorPortalResolutions, 'logical') : null, [interiorMetadata, routeFromId, routeToId, interiorPortalResolutions]);
  const geometryLinkedInteriorRoute = useMemo(() => interiorMetadata && routeFromId && routeToId ? findCadInteriorRoute(interiorMetadata, routeFromId, routeToId, interiorPortalResolutions, 'geometry-linked') : null, [interiorMetadata, routeFromId, routeToId, interiorPortalResolutions]);
  const drawingData = useMemo(() => createBlueprintSheetLayout(dimensions, drawing, scale), [drawing, scale, dimensions]);
  const evidenceReview = useMemo(() => createCadEvidenceReview(componentManifest), [componentManifest]);
  const clearanceThresholdUnits = clearanceThreshold.trim() === '' ? null : Number(clearanceThreshold);
  const clearanceFindings = useMemo(() => {
    if (!geometryMetrics || clearanceThresholdUnits === null || !Number.isFinite(clearanceThresholdUnits) || clearanceThresholdUnits < 0 || clearanceThresholdUnits > 1_000_000) return null;
    return findCadComponentClearanceIssues(componentManifest, clearanceThresholdUnits);
  }, [componentManifest, geometryMetrics, clearanceThresholdUnits]);
  const selectedComponent = componentManifest.find((part) => part.id === selectedComponentId) ?? null;
  const selectedMeshProjection = selectedComponent && modelData ? selectedComponent : null;
  const activeProjection = modelData && dimensionSource === 'geometry-verified FreeCAD metadata' ? blueprintProjections[drawing] : null;
  const projectedPath = useMemo(() => {
    if (!activeProjection) return null;
    const { minX, minY, maxX, maxY } = activeProjection.bounds;
    const spanX = Math.max(maxX - minX, 1e-9), spanY = Math.max(maxY - minY, 1e-9);
    const mmPerModelUnit = 1000 / scale;
    const projectedWidth = spanX * mmPerModelUnit, projectedHeight = spanY * mmPerModelUnit;
    const offsetX = drawingData.x + (drawingData.modelWidthMm - projectedWidth) / 2;
    const offsetY = drawingData.y + (drawingData.modelHeightMm - projectedHeight) / 2;
    return activeProjection.points.map((point, index) => `${index ? 'L' : 'M'}${offsetX + (point.x - minX) * mmPerModelUnit},${offsetY + (maxY - point.y) * mmPerModelUnit}`).join(' ') + ' Z';
  }, [activeProjection, drawingData]);

  const handleMetadataFile = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json') || file.size > 1024 * 1024) {
      setImportError('Choose a FreeCAD dimensions JSON sidecar no larger than 1 MB.');
      return;
    }
    try {
      if (!modelData || !modelName) throw new Error('Import the inspection GLB first, then select a sidecar exported for that exact GLB file.');
      const parsed: unknown = JSON.parse(await file.text());
      const sidecarDimensions = await verifyCadMetadataForModel(parsed, modelData, modelName);
      const measuredSize = await new Promise<THREE.Vector3>((resolve, reject) => {
        new GLTFLoader().parse(
          modelData.slice(0),
          '',
          (gltf) => {
            gltf.scene.updateMatrixWorld(true);
            const bounds = new THREE.Box3().setFromObject(gltf.scene);
            resolve(bounds.getSize(new THREE.Vector3()));
          },
          (error) => reject(error),
        );
      });
      const validated = validateMeasuredGlbEnvelope(sidecarDimensions, measuredSize);
      setDimensions(validated);
      setDimensionSource('geometry-verified FreeCAD metadata');
      setImportError('');
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'The FreeCAD metadata file is invalid.');
    }
  };

  const handleSpatialPreflightFile = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json') || file.size > 2 * 1024 * 1024) {
      setImportError('Choose a spatial preflight JSON file no larger than 2 MB.');
      return;
    }
    try {
      if (!modelData || componentManifest.length === 0) throw new Error('Import a GLB and wait for its component inventory before running spatial preflight.');
      const parsed: unknown = JSON.parse(await file.text());
      const manifest = validateSpatialPreflightManifest(parsed);
      const modelBinding = { fileName: modelName, byteLength: modelData.byteLength, sha256: await calculateCadModelSha256(modelData) };
      verifySpatialModelBinding(manifest, modelBinding);
      if (dimensionSource !== 'geometry-verified FreeCAD metadata') {
        throw new Error('Load and verify the SHA-256-bound FreeCAD metadata sidecar first. Spatial mesh measurements require its explicit metre units and glTF Y-up coordinate frame.');
      }
      const geometryByPath = await new Promise<Map<string, SpatialMeshGeometryEvidence>>((resolve, reject) => {
        new GLTFLoader().parse(modelData.slice(0), '', (gltf) => {
          try {
            gltf.scene.updateMatrixWorld(true);
            // Object3D UUIDs are generated per GLTF parse and cannot identify meshes
            // across the earlier render parse and this evidence parse. Resolve by the
            // exported hierarchy path instead, and fail closed if a path is ambiguous.
            const meshesByPath = new Map<string, THREE.Mesh[]>();
            gltf.scene.traverse((object) => {
              if (!(object instanceof THREE.Mesh) || !isCadObjectEffectivelyVisible(object, gltf.scene)) return;
              // Mirror the manifest's visibility and non-empty-bounds filters so a
              // hidden or empty duplicate cannot poison a valid evidence lookup.
              if (new THREE.Box3().setFromObject(object).isEmpty()) return;
              const hierarchyPath = getCadHierarchyPath(object, gltf.scene);
              if (!hierarchyPath) return;
              const matches = meshesByPath.get(hierarchyPath) ?? [];
              matches.push(object);
              meshesByPath.set(hierarchyPath, matches);
            });
            const evidence = new Map<string, SpatialMeshGeometryEvidence>();
            const requiredGeometryPaths = new Set([
              ...manifest.walkableSurfaces.map((item) => item.meshPath),
              ...manifest.obstacleMeshPaths,
              ...manifest.portalClearances.map((item) => item.meshPath),
            ]);
            for (const meshPath of requiredGeometryPaths) {
              const matches = meshesByPath.get(meshPath) ?? [];
              if (matches.length > 1) {
                throw new Error(`Spatial mesh path "${meshPath}" is ambiguous in the imported CAD hierarchy; use a uniquely named component path.`);
              }
              const mesh = matches[0];
              if (!mesh) continue;
              const position = mesh.geometry.getAttribute('position');
              if (!position || position.itemSize !== 3 || !('array' in position)) {
                throw new Error(`Spatial mesh "${meshPath}" has no supported 3D position attribute.`);
              }
              const index = mesh.geometry.index?.array;
              const analysis = analyzeCadTriangleGeometry({
                positions: position.array,
                indices: index,
                matrixWorldElements: mesh.matrixWorld.elements,
                declaredUnit: 'm',
              });
              const isPortal = manifest.portalClearances.some((item) => item.meshPath === meshPath);
              const portalAperture = isPortal
                ? measureRectangularPortalAperture({ positions: analysis.worldPositionsM, indices: index })
                : undefined;
              evidence.set(meshPath, { diagnostics: analysis.diagnostics, worldPositionsM: analysis.worldPositionsM, indices: index, ...(isPortal ? { portalAperture } : {}) });
            }
            resolve(evidence);
          } catch (error) { reject(error); }
        }, reject);
      });
      const result = runSpatialPreflight(manifest, componentManifest.map((component) => ({ path: component.path })), geometryByPath);
      setSpatialPreflight(result);
      setImportError('');
    } catch (error) {
      setSpatialPreflight(null);
      setImportError(error instanceof Error ? error.message : 'The spatial preflight manifest is invalid.');
    }
  };

  const handleSweptCorridorManifestFile = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json') || file.size > 2 * 1024 * 1024) {
      setImportError('Choose a swept-corridor JSON file no larger than 2 MB.');
      return;
    }
    try {
      if (!modelData || componentManifest.length === 0) throw new Error('Import a GLB and wait for its component inventory before evaluating a swept corridor.');
      if (dimensionSource !== 'geometry-verified FreeCAD metadata') {
        throw new Error('Load and verify the SHA-256-bound FreeCAD metadata sidecar first. Swept-corridor geometry requires verified metre units and the imported model coordinate frame.');
      }
      const parsed: unknown = JSON.parse(await file.text());
      const manifest = validateSweptCorridorManifest(parsed);
      const modelBinding = { fileName: modelName, byteLength: modelData.byteLength, sha256: await calculateCadModelSha256(modelData) };
      verifySweptCorridorModelBinding(manifest, modelBinding);
      const geometryByPath = await new Promise<Map<string, SweptCorridorMeshEvidence>>((resolve, reject) => {
        new GLTFLoader().parse(modelData.slice(0), '', (gltf) => {
          try {
            gltf.scene.updateMatrixWorld(true);
            const meshesByPath = new Map<string, THREE.Mesh[]>();
            gltf.scene.traverse((object) => {
              if (!(object instanceof THREE.Mesh) || !isCadObjectEffectivelyVisible(object, gltf.scene)) return;
              if (new THREE.Box3().setFromObject(object).isEmpty()) return;
              const path = getCadHierarchyPath(object, gltf.scene);
              if (!path) return;
              const matches = meshesByPath.get(path) ?? [];
              matches.push(object);
              meshesByPath.set(path, matches);
            });
            const evidence = new Map<string, SweptCorridorMeshEvidence>();
            const requiredPaths = new Set(manifest.routes.flatMap((route) => route.obstacleMeshPaths));
            for (const path of requiredPaths) {
              const matches = meshesByPath.get(path) ?? [];
              if (matches.length > 1) throw new Error(`Swept-corridor obstacle path "${path}" is ambiguous in the imported CAD hierarchy.`);
              const mesh = matches[0];
              if (!mesh) continue;
              const position = mesh.geometry.getAttribute('position');
              if (!position || position.itemSize !== 3 || !('array' in position)) throw new Error(`Swept-corridor obstacle "${path}" has no supported 3D position attribute.`);
              const analysis = analyzeCadTriangleGeometry({
                positions: position.array,
                indices: mesh.geometry.index?.array,
                matrixWorldElements: mesh.matrixWorld.elements,
                declaredUnit: 'm',
              });
              evidence.set(path, { positions: analysis.worldPositionsM, indices: mesh.geometry.index?.array });
            }
            resolve(evidence);
          } catch (error) { reject(error); }
        }, reject);
      });
      setSweptCorridorResults(evaluateSweptCorridors(manifest, geometryByPath));
      setImportError('');
    } catch (error) {
      setSweptCorridorResults(null);
      setImportError(error instanceof Error ? error.message : 'The swept-corridor manifest is invalid.');
    }
  };

  const downloadSweptCorridorTemplate = async () => {
    if (!modelData || !modelName) return;
    try {
      const template = {
        schemaVersion: 1,
        coordinateFrame: {
          id: 'REPLACE_WITH_VERIFIED_FRAME_ID',
          originM: [0, 0, 0],
          xAxis: [1, 0, 0],
          yAxis: [0, 1, 0],
          zAxis: [0, 0, 1],
          handedness: 'right',
          units: 'm',
        },
        modelBinding: {
          fileName: modelName,
          byteLength: modelData.byteLength,
          sha256: await calculateCadModelSha256(modelData),
          digestAlgorithm: 'SHA-256',
        },
        routes: [{
          id: 'REPLACE_WITH_REVIEWED_ROUTE_ID',
          startM: [0, 0, 0],
          endM: [1, 0, 0],
          radiusM: 0.5,
          sampleSpacingM: 0.25,
          obstacleMeshPaths: ['REPLACE_WITH_EXACT_OBSTACLE_PATH'],
        }],
        authoringNotes: [
          'Replace every placeholder with controlled engineering inputs and exact imported component paths.',
          'Coordinates and radius are metres in the declared orthonormal frame; obstacle geometry is transformed into the imported model world-metre basis.',
          'The result only checks straight-line translation of a spherical body against the listed static obstacle meshes.',
          'The manifest does not prove that the obstacle inventory is complete. A clear result is for independent human review only.',
        ],
      };
      const blob = new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${modelName.replace(/\\.glb$/i, '')}.swept-corridor.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Could not create the swept-corridor template.');
    }
  };

  const downloadSpatialPreflightTemplate = async () => {
    if (!modelData || !modelName) return;
    try {
      const manifest = {
        schemaVersion: 1,
        modelBinding: {
          fileName: modelName,
          byteLength: modelData.byteLength,
          sha256: await calculateCadModelSha256(modelData),
          digestAlgorithm: 'SHA-256',
        },
        walkableSurfaces: [],
        obstacleMeshPaths: [],
        portalClearances: [],
        authoringNotes: [
          'Use exact component hierarchy paths from the exported component inventory.',
          'Bounds and portal dimensions are authored review inputs, not measurements or safety validation.',
          'Portal dimensions are in metres; only use them when the imported GLB has verified metre units.',
          'This template does not enable first-person navigation or certify collision safety.',
        ],
      };
      const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${modelName.replace(/\\.glb$/i, '')}.spatial-preflight.json`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Could not create the spatial preflight template.');
    }
  };

  const handleInteriorMetadataFile = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json') || file.size > 2 * 1024 * 1024) {
      setImportError('Choose an interior metadata JSON file no larger than 2 MB.');
      return;
    }
    try {
      if (!modelData || componentManifest.length === 0) throw new Error('Import a GLB model and wait for its component inventory before loading interior metadata.');
      const parsed: unknown = JSON.parse(await file.text());
      const validated = validateCadInteriorMetadata(parsed);
      verifyCadInteriorModelBinding(validated, { fileName: modelName, byteLength: modelData.byteLength, sha256: await calculateCadModelSha256(modelData) });
      setInteriorMetadata(validated);
      setInteriorRouteFromId(validated.rooms[0]?.id ?? '');
      setInteriorRouteToId(validated.rooms[1]?.id ?? validated.rooms[0]?.id ?? '');
      setFocusedInteriorRoomId('');
      setFirstPerson(false);
      setImportError('');
    } catch (error) {
      setInteriorMetadata(null);
      setImportError(error instanceof Error ? error.message : 'The interior metadata file is invalid.');
    }
  };

  const handleCadFile = async (file?: File) => {
    if (!file) return;
    const validation = validateCadUpload(file);
    if (!validation.valid) { setImportError(validation.reason); return; }
    try {
      const sourceBuffer = await file.arrayBuffer();
      const extension = file.name.toLowerCase().split('.').pop();
      let glbBuffer = sourceBuffer;

      // STL and OBJ are parsed locally and converted to an embedded GLB.
      // No external OBJ materials, textures, URLs or network resources are loaded.
      if (extension === 'stl' || extension === 'obj') {
        let imported: THREE.Object3D;
        if (extension === 'stl') {
          const geometry = new STLLoader().parse(sourceBuffer);
          if (!geometry.getAttribute('position')?.count) throw new Error('The STL file contains no vertex geometry.');
          geometry.computeVertexNormals();
          imported = new THREE.Group();
          imported.name = file.name.replace(/\.stl$/i, '');
          imported.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
            color: 0xb8c7d8, metalness: 0.45, roughness: 0.48,
          })));
        } else {
          const sourceText = new TextDecoder('utf-8', { fatal: true }).decode(sourceBuffer);
          imported = new OBJLoader().parse(sourceText);
          if (!imported.children.length) throw new Error('The OBJ file contains no model objects.');
        }

        imported.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(imported);
        if (bounds.isEmpty()) throw new Error('The imported CAD model has an empty geometry envelope.');
        const size = bounds.getSize(new THREE.Vector3());
        if (![size.x, size.y, size.z].every((value) => Number.isFinite(value) && value > 0)) {
          throw new Error('The imported CAD model has invalid or zero-sized geometry.');
        }

        const exporter = new GLTFExporter();
        glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
          exporter.parse(imported, (result) => {
            if (result instanceof ArrayBuffer) resolve(result);
            else reject(new Error('CAD conversion did not produce a binary GLB.'));
          }, reject, { binary: true, onlyVisible: true });
        });
      }

      const binaryCheck = validateGlbBinary(glbBuffer);
      if (!binaryCheck.valid) { setImportError(binaryCheck.reason); return; }
      setComponentManifest([]);
      setInteriorMetadata(null);
      setInteriorRouteFromId('');
      setInteriorRouteToId('');
      setFocusedInteriorRoomId('');
      setFirstPerson(false);
      setSelectedComponentId(null);
      setGeometryMetrics(null);
      setBlueprintProjections({ top: null, side: null, front: null });
      setIsolatedComponentId(null);
      setModelData(glbBuffer);
      setSourceCadName(file.name);
      setSourceCadFormat(extension === 'stl' || extension === 'obj' ? extension : 'glb');
      // Sidecar identity always names the exact bytes currently inspected. Converted STL/OBJ
      // files therefore use a distinct normalized GLB artifact name and digest.
      setModelName(extension === 'stl' || extension === 'obj' ? file.name.replace(/\.(stl|obj)$/i, '.glb') : file.name);
      // Imported STL/OBJ geometry is not presumed to be metres; sidecar verification is required.
      setSelectedAegisVesselId('');
      setDimensions({ lengthM: LENGTH, widthM: WIDTH, heightM: HEIGHT });
      setDimensionSource('nominal');
      setImportError(extension === 'stl' || extension === 'obj'
        ? 'Imported and converted locally to GLB. Confirm units and attach a matching verified FreeCAD sidecar before treating dimensions as physical metres.'
        : '');
      setMode('exterior');
      setBlueprints(false);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Could not parse or convert the selected CAD file.');
    }
  };

  const downloadNormalizedGlb = () => {
    if (!modelData || !modelName) return;
    const blob = new Blob([modelData], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = modelName; a.click();
    URL.revokeObjectURL(url);
  };

  const downloadComponentInventory = async () => {
    if (!modelData || componentManifest.length === 0 || !modelName) return;
    const sha256 = await calculateCadModelSha256(modelData);
    const inventory = {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      model: { fileName: modelName, byteLength: modelData.byteLength, sha256, digestAlgorithm: 'SHA-256', sourceFileName: sourceCadName || modelName, sourceFormat: sourceCadFormat || 'glb' },
      coordinateFrame: 'gltf-y-up-right-handed',
      units: 'authored-glb-units',
      physicalScaleVerified: dimensionSource === 'geometry-verified FreeCAD metadata',
      authoringGuidance: 'Use these exact hierarchy paths when creating the companion deck/room manifest. Assign a mesh path to a room only when its role and room association are confirmed from the source assembly. Bounds are measured mesh envelopes, not walkable volumes. Do not infer deck elevations, portals, room names or physical units from this inventory.',
      components: componentManifest.map(({ id, name, path, vertices, triangles, sizeM, centerM, surfaceAreaUnits2, materials }) => ({
        id, name, path, vertices, triangles, boundsSizeUnits: sizeM, boundsCenterUnits: centerM, surfaceAreaUnits2, materials,
        roomAssignment: null,
        engineeringFunction: null,
      })),
    };
    const blob = new Blob([JSON.stringify(inventory, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = modelName.replace(/\.glb$/i, '') + '-component-inventory.json'; a.click();
    URL.revokeObjectURL(url);
  };

  const downloadInteriorStarterManifest = async () => {
    if (!modelData || !modelName || componentManifest.length === 0) return;
    const manifest = {
      schemaVersion: 1,
      coordinateFrame: 'gltf-y-up-right-handed',
      units: 'glb',
      modelBinding: {
        fileName: modelName,
        byteLength: modelData.byteLength,
        sha256: await calculateCadModelSha256(modelData),
        digestAlgorithm: 'SHA-256',
      },
      decks: [],
      rooms: [],
      portals: [],
      authoringNotes: [
        'Add only decks and rooms supported by the source assembly.',
        'Copy meshPaths exactly from the companion component inventory export.',
        'Walkable bounds must be authored and reviewed as navigation volumes; mesh bounds are not walkable volumes.',
        'Add portals only where a real connection is established. A matching portal mesh does not prove a usable doorway.',
        'Keep all coordinates in this exact GLB authored unit system.',
      ],
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = modelName.replace(/\.glb$/i, '') + '-interior-manifest.json'; a.click();
    URL.revokeObjectURL(url);
  };

  const downloadEvidenceReport = async () => {
    const modelSha256 = modelData ? await calculateCadModelSha256(modelData) : null;
    const report = {
      schemaVersion: 5,
      generatedAt: new Date().toISOString(),
      application: 'Aether Warp Spacecraft Design Studio',
      model: { fileName: modelName || null, byteLength: modelData?.byteLength ?? null, sha256: modelSha256, digestAlgorithm: modelSha256 ? 'SHA-256' : null, sourceFileName: sourceCadName || null, sourceFormat: sourceCadFormat || null, normalizedArtifact: sourceCadFormat === 'stl' || sourceCadFormat === 'obj' },
      dimensions: { ...dimensions, source: dimensionSource, physicalScaleVerified: dimensionSource === 'geometry-verified FreeCAD metadata' },
      review: evidenceReview,
      geometryMetrics,
      geometryReview: geometryMetrics?.review ?? null,
      componentClearanceScreening: { requiredClearanceUnits: clearanceFindings === null ? null : clearanceThresholdUnits, units: 'authored GLB units', method: 'axis-aligned component bounding-box distance', findings: clearanceFindings },
      sectionInspection: { axis: sectionAxis.toUpperCase(), positionFraction: sectionPosition, planeCoordinateUnits: modelData ? sectionPosition * sectionHalfExtentsRef.current[sectionAxis] : null, units: 'authored GLB units', retainedHalfSpace: 'positive X', clippingEnabled: mode === 'section', segmentCount: sectionSegmentCount, method: 'world-transformed visible triangle/plane intersections plus material clipping' },

      interior: interiorMetadata ? { metadata: interiorMetadata, roomGeometryResolution: interiorRoomResolutions, portalGeometryResolution: interiorPortalResolutions, routeCheck: { fromRoomId: routeFromId, toRoomId: routeToId, logicalRoute: logicalInteriorRoute, geometryLinkedRoute: geometryLinkedInteriorRoute, limitation: 'Portal-linked routes are metadata graph paths only; they do not prove operable doors, collision-free navigation or traversability.' }, limitations: ['Room bounds are authored GLB-coordinate metadata and are not yet used as verified collision-free walkable navigation volumes.', 'A matched mesh path establishes hierarchy association only; it does not establish that a room is physically traversable.'] } : null,
      components: componentManifest.map(({ id, name, path, vertices, triangles, sizeM, centerM, surfaceAreaUnits2, materials }) => ({ id, name, path, vertices, triangles, sizeM, centerM, surfaceAreaUnits2, materials })),
      limitations: ['This is a reproducibility and geometry-screening record, not structural, thermal, propulsion, life-support or flight-safety certification.', 'SHA-256 identifies exact source bytes but does not establish model accuracy.', 'Envelope overlap findings are broad-phase candidates, not exact solid collision results.', 'Clearance distances are between axis-aligned component bounding boxes in authored GLB units, not exact surface-to-surface CAD measurements; rotated or irregular parts may produce conservative flags.'],
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'AETHER-WARP-CAD-EVIDENCE-REVIEW.json'; a.click(); URL.revokeObjectURL(url);
  };

  const downloadSvg = () => {
    const node = document.getElementById('aether-warp-blueprint');
    if (!node) return;
    const blob = new Blob([new XMLSerializer().serializeToString(node)], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `AETHER-WARP-${drawing}-1-to-${scale}.svg`; a.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;
  const deckNames: Record<Deck, string> = { bridge: 'Command bridge & observation', habitation: 'Crew quarters, galley & life support', engineering: 'Power core, propulsion & maintenance', cargo: 'Payload bay & fabrication workshop' };
  return (
    <div className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-2 sm:p-4">
      <section className="flex max-h-[96vh] w-full max-w-[1480px] flex-col overflow-hidden rounded-2xl border border-cyan-900/70 bg-[#070d18] shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-slate-800 bg-[#0b1422] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3"><Move3D className="h-6 w-6 text-cyan-300" /><div><h2 className="text-base font-bold text-slate-100 sm:text-lg">Aether Warp · Spacecraft Design Studio</h2><p className="text-[10px] font-mono text-slate-400">360° digital twin · interior inspection · scaled drawing suite</p></div></div>
          <button type="button" onClick={onClose} aria-label="Close design studio" className="rounded-lg border border-slate-700 p-2 text-slate-300"><X className="h-4 w-4" /></button>
        </header>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 p-3">
          {(['exterior', 'interior', 'cutaway', 'exploded', 'section'] as ViewMode[]).map((v) => <button key={v} type="button" disabled={v === 'section' && !modelData} onClick={() => { setMode(v); setBlueprints(false); }} className={`rounded-lg border px-3 py-2 text-[11px] capitalize disabled:cursor-not-allowed disabled:opacity-40 ${mode === v && !blueprints ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>{v === 'cutaway' ? 'Hull cutaway' : v === 'exploded' ? 'Exploded view' : v === 'section' ? 'True section' : v}</button>)}
          {mode === 'section' && modelData && <div className="flex min-w-[230px] items-center gap-2 rounded-lg border border-cyan-900/70 px-2 py-1.5 text-[10px] text-cyan-100"><label className="flex items-center gap-1">Axis <select aria-label="Section plane axis" value={sectionAxis} onChange={(event) => setSectionAxis(event.target.value as 'x' | 'y' | 'z')} className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-cyan-100"><option value="x">X</option><option value="y">Y</option><option value="z">Z</option></select></label><label className="flex min-w-0 flex-1 items-center gap-2">Cut <input aria-label={`Section plane ${sectionAxis.toUpperCase()} position`} type="range" min={-1} max={1} step={0.01} value={sectionPosition} onChange={(event) => setSectionPosition(Number(event.target.value))} className="min-w-0 flex-1 accent-cyan-400" /><span className="w-10 text-right tabular-nums">{sectionPosition.toFixed(2)}</span></label></div>}
          <button type="button" onClick={() => setBlueprints((v) => !v)} className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-[11px] text-slate-300"><Ruler className="h-3.5 w-3.5" />{blueprints ? 'Back to 3D' : 'Scaled blueprints'}</button>
          {!blueprints && mode === 'interior' && <button type="button" disabled={Boolean(modelData)} title={modelData ? 'Imported GLB collision-safe walking is not yet implemented.' : 'Walk the procedural concept interior.'} aria-pressed={firstPerson} onClick={() => setFirstPerson((v) => !v)} className={`rounded-lg border px-3 py-2 text-[11px] ${firstPerson ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>{firstPerson ? 'Exit walk mode' : 'Walk interior · WASD'}</button>}
          {!blueprints && <button type="button" onClick={() => setAutoRotate((v) => !v)} className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-[11px] text-cyan-200"><RotateCcw className="h-3.5 w-3.5" />{autoRotate ? 'Stop orbit' : '360° auto orbit'}</button>}
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_290px]">
          <main className="relative min-h-[390px] bg-[#050b15] lg:min-h-[560px]">
            {blueprints ? <div className="h-full p-3 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div className="flex gap-2">{(['top', 'side', 'front'] as Drawing[]).map((v) => <button key={v} onClick={() => setDrawing(v)} className={`rounded border px-3 py-1.5 text-xs uppercase ${drawing === v ? 'border-cyan-400 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>{v} view</button>)}</div><button onClick={downloadSvg} className="flex items-center gap-1.5 rounded-lg bg-cyan-500/15 px-3 py-2 text-xs text-cyan-200"><Download className="h-3.5 w-3.5" />Export SVG</button></div>
              <svg id="aether-warp-blueprint" xmlns="http://www.w3.org/2000/svg" width={`${drawingData.widthMm}mm`} height={`${drawingData.heightMm}mm`} viewBox={`0 0 ${drawingData.widthMm} ${drawingData.heightMm}`} className="h-[340px] w-full rounded-xl border border-cyan-900/50 bg-[#061522] sm:h-[450px]" role="img" aria-label={`Spacecraft ${drawing} envelope-scaled schematic at 1 to ${scale}`}>
                <defs><pattern id="aether-grid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#16435b" strokeWidth=".2" /></pattern></defs>
                <rect width={drawingData.widthMm} height={drawingData.heightMm} fill="#061522" /><rect width={drawingData.widthMm} height={drawingData.heightMm} fill="url(#aether-grid)" />
                <g fill="none" stroke="#70d8f4" strokeWidth=".6">
                  {!activeProjection && drawing === 'top' && <><path d={`M${drawingData.x + drawingData.modelWidthMm / 2} ${drawingData.y} L${drawingData.x + drawingData.modelWidthMm * .82} ${drawingData.y + drawingData.modelHeightMm * .3} L${drawingData.x + drawingData.modelWidthMm} ${drawingData.y + drawingData.modelHeightMm * .4} V${drawingData.y + drawingData.modelHeightMm * .6} L${drawingData.x + drawingData.modelWidthMm * .82} ${drawingData.y + drawingData.modelHeightMm * .7} L${drawingData.x + drawingData.modelWidthMm / 2} ${drawingData.y + drawingData.modelHeightMm} L${drawingData.x + drawingData.modelWidthMm * .18} ${drawingData.y + drawingData.modelHeightMm * .7} L${drawingData.x} ${drawingData.y + drawingData.modelHeightMm * .6} V${drawingData.y + drawingData.modelHeightMm * .4} L${drawingData.x + drawingData.modelWidthMm * .18} ${drawingData.y + drawingData.modelHeightMm * .3} Z`} /><path d={`M${drawingData.x + drawingData.modelWidthMm / 2} ${drawingData.y}V${drawingData.y + drawingData.modelHeightMm}`} strokeDasharray="2 2" /></>}
                  {!activeProjection && drawing === 'side' && <><path d={`M${drawingData.x} ${drawingData.y + drawingData.modelHeightMm * .55} L${drawingData.x + drawingData.modelWidthMm * .12} ${drawingData.y + drawingData.modelHeightMm * .25} L${drawingData.x + drawingData.modelWidthMm * .84} ${drawingData.y + drawingData.modelHeightMm * .25} L${drawingData.x + drawingData.modelWidthMm} ${drawingData.y + drawingData.modelHeightMm * .55} L${drawingData.x + drawingData.modelWidthMm * .84} ${drawingData.y + drawingData.modelHeightMm * .8} L${drawingData.x + drawingData.modelWidthMm * .12} ${drawingData.y + drawingData.modelHeightMm * .8} Z`} /><path d={`M${drawingData.x + drawingData.modelWidthMm * .3} ${drawingData.y + drawingData.modelHeightMm * .25}V${drawingData.y + drawingData.modelHeightMm * .8} M${drawingData.x + drawingData.modelWidthMm * .6} ${drawingData.y + drawingData.modelHeightMm * .25}V${drawingData.y + drawingData.modelHeightMm * .8}`} strokeDasharray="2 2" /></>}
                  {!activeProjection && drawing === 'front' && <><ellipse cx={drawingData.x + drawingData.modelWidthMm / 2} cy={drawingData.y + drawingData.modelHeightMm / 2} rx={drawingData.modelWidthMm / 2} ry={drawingData.modelHeightMm / 2} /><circle cx={drawingData.x + drawingData.modelWidthMm / 2} cy={drawingData.y + drawingData.modelHeightMm / 2} r={Math.min(drawingData.modelWidthMm, drawingData.modelHeightMm) * .28} /><path d={`M${drawingData.x + drawingData.modelWidthMm / 2} ${drawingData.y}V${drawingData.y + drawingData.modelHeightMm} M${drawingData.x} ${drawingData.y + drawingData.modelHeightMm / 2}H${drawingData.x + drawingData.modelWidthMm}`} strokeDasharray="2 2" /></>}
                  {projectedPath && <path d={projectedPath} fill="none" stroke="#70d8f4" strokeWidth=".8" />}
                  <path d={`M${drawingData.x} ${drawingData.y - 4}V${drawingData.y + drawingData.modelHeightMm + 4} M${drawingData.x + drawingData.modelWidthMm} ${drawingData.y - 4}V${drawingData.y + drawingData.modelHeightMm + 4} M${drawingData.x} ${drawingData.y - 3}H${drawingData.x + drawingData.modelWidthMm}`} strokeWidth=".25" />
                </g>
                <g fill="#a5e9fa" fontFamily="monospace" fontSize="3.5">
                  <text x={drawingData.marginMm} y="8">AETHER WARP · {drawing.toUpperCase()} VIEW · ENVELOPE SCHEMATIC</text>
                  <text x={drawingData.x + drawingData.modelWidthMm / 2} y={drawingData.y + drawingData.modelHeightMm + 10} textAnchor="middle">{drawingData.dimensionA} m</text>
                  <text x={drawingData.marginMm} y={drawingData.heightMm - 8}>{dimensionSource === 'nominal' ? 'NOMINAL' : 'IMPORTED / GEOMETRY VERIFIED'} · {dimensions.lengthM} × {dimensions.widthM} × {dimensions.heightM} m</text>
                  <text x={drawingData.widthMm - drawingData.marginMm} y="8" textAnchor="end">{dimensionSource === 'geometry-verified FreeCAD metadata' ? `SCALE 1:${scale}` : `TARGET SCALE 1:${scale} · NOT VERIFIED`}</text>
                  <text x={drawingData.widthMm - drawingData.marginMm} y={drawingData.heightMm - 8} textAnchor="end">SCHEMATIC · NOT FOR FABRICATION</text>
                  <text x={drawingData.marginMm} y={drawingData.heightMm - 2}>CUSTOM SHEET · DIMENSIONS IN mm UNLESS NOTED</text>
                </g>
              </svg>
              <p className="mt-2 text-[10px] text-amber-300">SVG export uses a physical millimetre viewBox at the selected ratio, with a custom sheet sized around the model envelope. Geometry-derived silhouettes are shown at physical scale only after the GLB is bound to checksum-verified FreeCAD metre metadata. Hidden-line removal and fabrication drawing rules are not included. Without verified metadata, the outline remains illustrative.</p>
            </div> : <><div ref={mount} className="absolute inset-0" />{graphicsError && <div className="absolute inset-0 grid place-items-center p-8 text-center text-sm text-amber-200">{graphicsError}</div>}<div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-slate-700 bg-slate-950/85 px-3 py-2 text-[10px] font-mono text-cyan-100">{mode === 'interior' && firstPerson ? 'WASD / ARROWS · MOVE · DRAG TO LOOK · BOUNDED DECK WALK' : mode === 'section' ? `GLB SECTION · ${sectionAxis.toUpperCase()}=${(sectionPosition * sectionHalfExtentsRef.current[sectionAxis]).toFixed(3)} · RETAIN +${sectionAxis.toUpperCase()} · ${sectionSegmentCount} CUT SEGMENTS` : 'CLICK/TAP A MESH TO SELECT · ORBIT · DRAG TO ROTATE · SCROLL TO ZOOM · RIGHT-DRAG TO PAN'}</div>{mode === 'interior' && firstPerson && <div className="absolute bottom-3 right-3 grid grid-cols-3 gap-1 rounded-xl border border-slate-700 bg-slate-950/85 p-2 touch-none" aria-label="Touch movement controls"><span /><button type="button" aria-label="Move forward" className="h-10 w-10 rounded bg-cyan-900/70 text-cyan-100" onPointerDown={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }))} onPointerUp={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }))} onPointerLeave={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }))} onPointerCancel={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w' }))}>↑</button><span /><button type="button" aria-label="Move left" className="h-10 w-10 rounded bg-cyan-900/70 text-cyan-100" onPointerDown={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))} onPointerUp={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'a' }))} onPointerLeave={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'a' }))} onPointerCancel={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'a' }))}>←</button><button type="button" aria-label="Move backward" className="h-10 w-10 rounded bg-cyan-900/70 text-cyan-100" onPointerDown={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 's' }))} onPointerUp={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 's' }))} onPointerLeave={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 's' }))} onPointerCancel={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 's' }))}>↓</button><button type="button" aria-label="Move right" className="h-10 w-10 rounded bg-cyan-900/70 text-cyan-100" onPointerDown={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }))} onPointerUp={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd' }))} onPointerLeave={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd' }))} onPointerCancel={() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd' }))}>→</button></div>}<div className="absolute bottom-3 left-3 rounded-lg border border-cyan-800 bg-slate-950/90 px-3 py-2 text-[10px] text-cyan-200">{mode === 'interior' ? deckNames[deck] : mode === 'section' ? 'Imported triangle geometry · X-plane intersection' : mode === 'cutaway' ? 'Hull transparent · interior systems exposed' : mode === 'exploded' ? 'Hull · propulsion · field rings · structural assemblies' : 'Exterior digital twin · all sides accessible'}</div></>}
          </main>
          <aside className="space-y-4 border-t border-slate-800 bg-[#0a1220] p-4 lg:border-l lg:border-t-0">
            <div><h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-slate-200"><Layers className="h-4 w-4 text-cyan-300" />Inspection controls</h3><p className="text-xs text-slate-400">Model envelope: {dimensions.lengthM} m × {dimensions.widthM} m × {dimensions.heightM} m</p><p className="mt-1 text-[10px] text-slate-500">Dimensions: {dimensionSource}</p>{geometryMetrics && <div className="mt-2 rounded border border-slate-700 p-2"><p className="text-[10px] font-semibold text-cyan-200">Geometry diagnostics</p><label className="mt-2 block text-[9px] text-slate-300" htmlFor="cad-clearance-threshold">Required component clearance · authored GLB units</label><input id="cad-clearance-threshold" type="number" min="0" max="1000000" step="any" inputMode="decimal" value={clearanceThreshold} onChange={(event) => setClearanceThreshold(event.target.value)} placeholder="Optional · enter threshold" className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-[10px] text-slate-200" />{clearanceThreshold.trim() !== '' && clearanceFindings === null && <p role="alert" className="text-[9px] text-rose-300">Enter a finite value from 0 to 1,000,000 GLB units.</p>}{clearanceFindings !== null && <div className="mt-1 rounded border border-slate-700 p-2"><p className="text-[9px] text-cyan-200">Clearance findings: {clearanceFindings.length} · threshold {clearanceThresholdUnits} GLB units</p>{clearanceFindings.length === 0 ? <p className="text-[9px] text-slate-400">No envelope pairs fall below this threshold.</p> : clearanceFindings.slice(0, 12).map((finding) => <p key={finding.firstComponentId + finding.secondComponentId} className="text-[9px] text-amber-200">{finding.status.replaceAll('_', ' ')} · {finding.firstComponentId} / {finding.secondComponentId} · gap {finding.measuredGapUnits.toFixed(4)} · deficit {finding.clearanceDeficitUnits.toFixed(4)} GLB units</p>)}{clearanceFindings.length > 12 && <p className="text-[9px] text-slate-400">Showing 12 of {clearanceFindings.length} findings; the evidence export contains all results.</p>}</div>}<p className="text-[8px] text-slate-500">AABB screening only; not surface-to-surface clearance. Leave blank to omit this check.</p><p className="mt-1 text-[9px] text-slate-400">{geometryMetrics.topology.meshCount} meshes · {geometryMetrics.topology.triangleCount.toLocaleString()} triangles · {geometryMetrics.topology.degenerateTriangles} degenerate</p><p className="text-[9px] text-slate-400">Boundary edges: {geometryMetrics.topology.boundaryEdges} · non-manifold edges: {geometryMetrics.topology.nonManifoldEdges}</p><p className="text-[9px] text-slate-400">Closed meshes: {geometryMetrics.topology.closedMeshCount}</p><p className="text-[9px] text-amber-200">Potential component envelope overlaps: {geometryMetrics.overlapCandidates.length}</p><p className="text-[9px] text-slate-400">{geometryMetrics.enclosedVolumeUnits3 === null ? 'Enclosed volume unavailable: topology did not pass closed-mesh screening.' : `Enclosed volume: ${geometryMetrics.enclosedVolumeUnits3.toFixed(3)} GLB units³`}</p>{geometryMetrics.surfaceCentroid && <p className="text-[9px] text-slate-400">Surface centroid: {geometryMetrics.surfaceCentroid.x.toFixed(3)}, {geometryMetrics.surfaceCentroid.y.toFixed(3)}, {geometryMetrics.surfaceCentroid.z.toFixed(3)} GLB units</p>}<p className="mt-1 text-[9px] text-amber-200">Screening: {geometryMetrics.review.status.replaceAll('_', ' ')}</p>{geometryMetrics.review.findings.map((finding) => <p key={finding.code} className="text-[8px] text-amber-200">{finding.code}: {finding.message}</p>)}<p className="mt-1 text-[8px] text-slate-500">Heuristic mesh screening only; not structural, collision, or flight certification.</p></div>}<p className="mt-1 text-[10px] text-slate-500">Orbit around the entire hull and zoom in to inspect assemblies.</p></div>
            <div className="border-t border-slate-800 pt-3"><label htmlFor="aegis-vessel-select" className="mb-2 block text-[11px] font-semibold text-slate-200">Aegis-Yard vessel envelope</label><select id="aegis-vessel-select" value={selectedAegisVesselId} onChange={(event) => { const id = event.target.value; setSelectedAegisVesselId(id); const vessel = AEGIS_YARD_FLEET.find((item) => item.id === id); if (vessel) { setDimensions({ lengthM: vessel.dimensionsM.length, widthM: vessel.dimensionsM.beam, heightM: vessel.dimensionsM.height }); setDimensionSource('nominal'); setBlueprints(false); setImportError(''); } }} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"><option value="">Generic concept envelope</option>{AEGIS_YARD_FLEET.map((vessel) => <option key={vessel.id} value={vessel.id}>{vessel.designation} · {vessel.name}</option>)}</select>{selectedAegisVessel && <div className="mt-2 rounded border border-cyan-900/60 p-2"><p className="text-[10px] font-semibold text-cyan-200">{selectedAegisVessel.designation} · {selectedAegisVessel.name}</p><p className="text-[9px] text-slate-300">Envelope: {selectedAegisVessel.dimensionsM.length} × {selectedAegisVessel.dimensionsM.beam} × {selectedAegisVessel.dimensionsM.height} m</p><p className="text-[9px] text-slate-400">Mass: {selectedAegisVessel.massKg?.toLocaleString() ?? 'Unknown'} kg · Crew: {selectedAegisVessel.crewCount ?? 'Unknown'}</p><p className="text-[9px] text-amber-300">Source: {selectedAegisVessel.sourceTraceability} · Evidence: {selectedAegisVessel.evidenceClass.toUpperCase()}</p><p className="mt-1 text-[9px] text-amber-200">Envelope and blueprint labels only. This selection does not load or create a vessel CAD mesh; the 3D concept hull remains generic until its source assembly is imported.</p></div>}<p className="mt-1 text-[9px] text-slate-500">Select a vessel to use its source dimensions in the envelope schematic. Source maturity is not verification.</p></div><div className="border-t border-slate-800 pt-3"><label className="mb-2 block text-[11px] font-semibold text-slate-200">Import engineering model (GLB / STL / OBJ)</label><input type="file" accept=".glb,model/gltf-binary,.stl,model/stl,.obj,text/plain" onChange={(event) => void handleCadFile(event.target.files?.[0])} className="block w-full text-[10px] text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-cyan-500/15 file:px-2 file:py-1.5 file:text-cyan-200"/><p className="mt-1 text-[10px] text-slate-500">GLB, STL and OBJ · max 100 MB. STL/OBJ convert locally; download the normalized GLB before creating its matching FreeCAD sidecar. Units stay unverified until digest + geometry checks pass.</p><label className="mt-2 block text-[11px] font-semibold text-slate-200">FreeCAD dimensions sidecar (.json)</label><input type="file" accept=".json,application/json" onChange={(event) => void handleMetadataFile(event.target.files?.[0])} className="block w-full text-[10px] text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-cyan-500/15 file:px-2 file:py-1.5 file:text-cyan-200" /><label className="mt-2 block text-[11px] font-semibold text-slate-200">Deck / room manifest (.json)</label><input type="file" accept=".json,application/json" disabled={!modelData || componentManifest.length === 0} onChange={(event) => void handleInteriorMetadataFile(event.target.files?.[0])} className="block w-full text-[10px] text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-cyan-500/15 file:px-2 file:py-1.5 file:text-cyan-200 disabled:opacity-40" /><p className="mt-1 text-[9px] text-slate-500">Optional manifest: deck IDs, rooms, mesh paths, walkable bounds and portals. Uses authored GLB units.</p><div className="mt-2 rounded border border-slate-700 p-2"><label className="block text-[10px] font-semibold text-slate-200">Swept-corridor manifest (.json)</label><button type="button" disabled={!modelData || !componentManifest.length} onClick={() => void downloadSweptCorridorTemplate()} className="mt-1 rounded border border-cyan-800 px-2 py-1 text-[9px] text-cyan-200 disabled:opacity-40">Export model-bound corridor template</button><input type="file" accept=".json,application/json" disabled={!modelData || !componentManifest.length} onChange={(event) => void handleSweptCorridorManifestFile(event.target.files?.[0])} className="mt-2 block w-full text-[9px] text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-cyan-500/15 file:px-2 file:py-1 file:text-cyan-200 disabled:opacity-40" />{sweptCorridorResults && <div className="mt-2 rounded border border-slate-700 p-2"><p className="text-[10px] font-semibold text-amber-200">Swept-corridor results · human review only</p>{sweptCorridorResults.map((route) => <div key={route.routeId} className="mt-1"><p className={route.status === 'blocked' ? 'text-[10px] text-rose-300' : 'text-[10px] text-amber-200'}>{route.routeId}: {route.status.replaceAll('-', ' ')}</p>{route.obstacleResults.map((obstacle) => <p key={obstacle.meshPath} className="text-[9px] text-slate-300">{obstacle.meshPath}: {obstacle.status}{obstacle.sampledCentres === undefined ? '' : ` · ${obstacle.sampledCentres} centres · conservative radius ${obstacle.conservativeRadiusM?.toFixed(3)} m`}</p>)}</div>)}<p className="mt-1 text-[8px] text-amber-200">Straight-line spherical-body check against listed static meshes only. A clear result does not prove complete obstacle coverage, navigation, accessibility or safety.</p></div>}</div><div className="mt-2 rounded border border-slate-700 p-2"><label className="block text-[10px] font-semibold text-slate-200">Spatial preflight manifest (.json)</label><button type="button" disabled={!modelData || !componentManifest.length} onClick={() => void downloadSpatialPreflightTemplate()} className="mt-1 rounded border border-cyan-800 px-2 py-1 text-[9px] text-cyan-200 disabled:opacity-40">Export model-bound spatial template</button><input type="file" accept=".json,application/json" disabled={!modelData || !componentManifest.length} onChange={(event) => void handleSpatialPreflightFile(event.target.files?.[0])} className="mt-2 block w-full text-[9px] text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-cyan-500/15 file:px-2 file:py-1 file:text-cyan-200 disabled:opacity-40" />{spatialPreflight && <div className="mt-2 rounded border border-slate-700 p-2"><p className={spatialPreflight.status === 'blocked' ? 'text-[10px] font-semibold text-rose-300' : 'text-[10px] font-semibold text-amber-200'}>Spatial preflight: {spatialPreflight.status.replaceAll('-', ' ')}</p>{spatialPreflight.coverageIssues.map((issue) => <p key={issue} className="text-[9px] text-rose-200">Coverage gap: {issue}</p>)}<p className="text-[9px] text-slate-300">Walkable refs: {spatialPreflight.matchedWalkableSurfacePaths.length} matched / {spatialPreflight.missingWalkableSurfacePaths.length} missing</p><p className="text-[9px] text-slate-300">Obstacle refs: {spatialPreflight.matchedObstaclePaths.length} matched / {spatialPreflight.missingObstaclePaths.length} missing</p>{spatialPreflight.obstacleGeometry.map((obstacle) => <p key={obstacle.meshPath} className={obstacle.status === 'measured' ? 'text-[9px] text-emerald-300' : 'text-[9px] text-rose-300'}>Obstacle {obstacle.meshPath}: {obstacle.status.replaceAll('-', ' ')}{obstacle.minimumGapM === null ? '' : ` · vertical gap ${obstacle.minimumGapM.toFixed(3)} m`}</p>)}{spatialPreflight.walkableGeometry.map((surface) => <p key={surface.id} className={surface.status === 'measured' ? 'text-[9px] text-emerald-300' : 'text-[9px] text-rose-300'}>Walkable geometry {surface.id}: {surface.status.replaceAll('-', ' ')}{surface.surfaceAreaM2 === null ? '' : ` · ${surface.surfaceAreaM2.toFixed(3)} m² · horizontal fraction ${(surface.nearHorizontalAreaFraction ?? 0).toFixed(3)}`}</p>)}{spatialPreflight.portals.map((portal) => <p key={portal.id} className="text-[9px] text-slate-400">{portal.id}: {portal.geometryStatus} · {portal.clearanceStatus.replaceAll('-', ' ')}{portal.measuredWidthM === null ? '' : ` · measured ${portal.measuredWidthM.toFixed(3)} × ${portal.measuredHeightM?.toFixed(3)} m · margins ${portal.widthMarginM?.toFixed(3)} / ${portal.heightMarginM?.toFixed(3)} m`}</p>)}<p className="mt-1 text-[8px] text-amber-200">Human review only. Obstacle triangles are tested against authored floor envelopes; swept-volume, structural and safety checks are not included. Imported-model walking remains disabled.</p></div>}</div>{interiorMetadata && <div className="mt-2 rounded border border-cyan-900/60 p-2"><p className="text-[10px] font-semibold text-cyan-200">Imported interior manifest · {interiorMetadata.decks.length} decks · {interiorMetadata.rooms.length} rooms · {interiorMetadata.portals.length} portals</p>{(focusedInteriorRoomId || focusedInteriorDeckId) && <button type="button" onClick={() => { setFocusedInteriorRoomId(''); setFocusedInteriorDeckId(''); }} className="mt-1 rounded border border-cyan-800 px-2 py-1 text-[9px] text-cyan-200">Show full assembly</button>}{interiorMetadata.decks.map((item) => <div key={item.id} className="mt-2"><p className="text-[10px] font-semibold text-slate-200">{item.name} · elevation {item.elevationUnits} GLB units</p><button type="button" disabled={!interiorMetadata.rooms.some((room) => room.deckId === item.id)} onClick={() => { setFocusedInteriorDeckId(item.id); setFocusedInteriorRoomId(''); setIsolatedComponentId(null); setSelectedComponentId(null); setMode('exterior'); setBlueprints(false); setFirstPerson(false); }} className="mt-1 rounded border border-cyan-800 px-2 py-1 text-[9px] text-cyan-200 disabled:opacity-40">Focus entire deck</button>{interiorMetadata.rooms.filter((room) => room.deckId === item.id).map((room) => { const resolution = interiorRoomResolutions.find((entry) => entry.roomId === room.id); return <div key={room.id} className="mt-1 border-l border-slate-700 pl-2"><p className="text-[10px] text-slate-200">{room.name}</p><p className="text-[9px] text-slate-400">{resolution?.matchedMeshPaths.length ?? 0} matched · {resolution?.missingMeshPaths.length ?? 0} missing GLB paths</p><button type="button" disabled={!resolution?.matchedMeshPaths.length} onClick={() => { setFocusedInteriorRoomId(room.id); setFocusedInteriorDeckId(''); setIsolatedComponentId(null); setSelectedComponentId(null); setMode('exterior'); setBlueprints(false); setFirstPerson(false); }} className="mt-1 rounded border border-cyan-800 px-2 py-1 text-[9px] text-cyan-200 disabled:opacity-40">Focus imported room</button>{resolution?.matchedMeshPaths.map((path) => { const component = componentManifest.find((part) => part.path === path); return <button key={path} type="button" onClick={() => { if (component) { setIsolatedComponentId(component.id); setSelectedComponentId(component.id); setMode('exterior'); setBlueprints(false); } }} className="mt-1 block max-w-full truncate text-left text-[9px] text-cyan-300 underline">Inspect {path}</button>; })}{resolution?.missingMeshPaths.map((path) => <p key={path} className="text-[9px] text-amber-300">Missing: {path}</p>)}</div>; })}</div>)}<div className="mt-2 border-t border-slate-800 pt-2"><p className="text-[10px] font-semibold text-slate-300">Portal geometry checks</p>{interiorPortalResolutions.map((portal) => <p key={portal.portalId} className="text-[9px] text-slate-400">{portal.portalId}: {portal.geometryStatus === 'matched' ? `matched · ${portal.matchedMeshPath}` : portal.geometryStatus === 'missing' ? `missing · ${portal.missingMeshPath}` : 'logical link only · no mesh path supplied'}</p>)}</div><div className="mt-2 border-t border-slate-800 pt-2"><p className="text-[10px] font-semibold text-slate-300">Room route connectivity</p><div className="mt-1 grid grid-cols-2 gap-1"><select aria-label="Route start room" value={routeFromId} onChange={(event) => setInteriorRouteFromId(event.target.value)} className="min-w-0 rounded border border-slate-700 bg-slate-950 px-1 py-1 text-[9px] text-slate-200">{interiorMetadata.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select><select aria-label="Route destination room" value={routeToId} onChange={(event) => setInteriorRouteToId(event.target.value)} className="min-w-0 rounded border border-slate-700 bg-slate-950 px-1 py-1 text-[9px] text-slate-200">{interiorMetadata.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></div><p className="mt-1 text-[9px] text-slate-400">{logicalInteriorRoute ? `Logical route: ${logicalInteriorRoute.roomIds.length} rooms · ${logicalInteriorRoute.portalIds.join(' → ') || 'same room'}` : 'No logical room-to-room route is defined.'}</p><p className="text-[9px] ${geometryLinkedInteriorRoute ? 'text-emerald-300' : 'text-amber-300'}">{geometryLinkedInteriorRoute ? `Geometry-linked route: ${geometryLinkedInteriorRoute.portalIds.join(' → ') || 'same room'}` : 'No route with all portal mesh paths matched in the imported GLB.'}</p></div><p className="mt-2 text-[9px] text-slate-500">Room and portal path matches identify imported hierarchy components only. They do not prove a usable doorway, connected walkable volume or collision-free navigation.</p></div>}{modelName && <p className="mt-1 break-all text-[10px] text-emerald-300">Inspection artifact: {modelName}</p>}{sourceCadName && <p className="mt-1 break-all text-[9px] text-slate-400">Original source: {sourceCadName} ({sourceCadFormat.toUpperCase()})</p>}{modelData && <button type="button" onClick={downloadNormalizedGlb} className="mt-2 w-full rounded border border-cyan-800 px-2 py-1.5 text-[10px] text-cyan-200">Download exact inspection GLB</button>}{importError && <p role="alert" className="mt-1 text-[10px] text-rose-300">{importError}</p>}{modelName && <button onClick={() => { setModelData(null); setModelName(''); setSourceCadName(''); setSourceCadFormat(''); setComponentManifest([]); setInteriorMetadata(null); setSpatialPreflight(null); setInteriorRouteFromId(''); setInteriorRouteToId(''); setFocusedInteriorRoomId(''); setFocusedInteriorDeckId(''); setFirstPerson(false); setGeometryMetrics(null); setIsolatedComponentId(null); setSelectedComponentId(null); setMode('exterior'); setSectionSegmentCount(0); setDimensions({ lengthM: LENGTH, widthM: WIDTH, heightM: HEIGHT }); setDimensionSource('nominal'); setImportError(''); }} className="mt-2 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300">Remove imported model</button>}</div><div className="border-t border-slate-800 pt-3">{modelData && <><div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-[11px] font-semibold text-slate-200">Imported assembly · {componentManifest.length} meshes</h3>{isolatedComponentId && <button type="button" onClick={() => setIsolatedComponentId(null)} className="rounded border border-cyan-700 px-2 py-1 text-[9px] text-cyan-200">Show all</button>}</div>{selectedComponent && <div className="mb-2 rounded border border-cyan-700/60 bg-cyan-950/30 p-2"><p className="text-[10px] font-semibold text-cyan-200">Selected · {selectedComponent.name}</p><p className="text-[9px] text-slate-300">Envelope: {selectedComponent.sizeM.x.toFixed(3)} × {selectedComponent.sizeM.y.toFixed(3)} × {selectedComponent.sizeM.z.toFixed(3)} GLB units</p><p className="text-[9px] text-slate-400">Centre: {selectedComponent.centerM.x.toFixed(3)}, {selectedComponent.centerM.y.toFixed(3)}, {selectedComponent.centerM.z.toFixed(3)}</p><p className="text-[9px] text-slate-400">Triangle surface area: {selectedComponent.surfaceAreaUnits2.toFixed(3)} GLB units²</p></div>}{componentManifest.length ? <div className="max-h-56 space-y-1 overflow-y-auto pr-1">{componentManifest.map((part) => <button type="button" key={part.id} aria-pressed={isolatedComponentId === part.id} onClick={() => setIsolatedComponentId((current) => current === part.id ? null : part.id)} className={`w-full rounded border p-2 text-left ${isolatedComponentId === part.id ? "border-cyan-500 bg-cyan-950/50" : "border-slate-800 bg-slate-950/60"}`}><p className="break-all text-[10px] font-medium text-cyan-200">{part.path}</p><p className="mt-1 text-[9px] text-slate-400">{part.triangles.toLocaleString()} triangles · {part.vertices.toLocaleString()} vertices</p><p className="text-[9px] text-slate-500">{part.sizeM.x.toFixed(3)} × {part.sizeM.y.toFixed(3)} × {part.sizeM.z.toFixed(3)} GLB units</p>{part.materials.length > 0 && <p className="break-all text-[9px] text-slate-500">Materials: {part.materials.join(", ")}</p>}<p className="mt-1 text-[9px] text-cyan-300">{isolatedComponentId === part.id ? "Isolated · tap to restore" : "Tap to isolate this mesh"}</p></button>)}</div> : <p className="text-[10px] text-slate-500">No mesh components found yet.</p>}<div className="mt-2 rounded border border-slate-700 p-2"><p className="text-[9px] font-semibold text-cyan-200">Automated engineering pre-review · metadata screening</p><p className="text-[9px] text-slate-400">{evidenceReview.status} · {evidenceReview.findings.length} findings</p><div className="mt-1 flex flex-wrap gap-1"><button type="button" onClick={downloadEvidenceReport} className="rounded border border-cyan-800 px-2 py-1 text-[9px] text-cyan-200">Export evidence JSON</button><button type="button" onClick={downloadComponentInventory} disabled={!componentManifest.length} className="rounded border border-cyan-800 px-2 py-1 text-[9px] text-cyan-200 disabled:opacity-40">Export component inventory</button><button type="button" onClick={downloadInteriorStarterManifest} disabled={!componentManifest.length} className="rounded border border-cyan-800 px-2 py-1 text-[9px] text-cyan-200 disabled:opacity-40">Export bound interior template</button></div>{evidenceReview.findings.slice(0, 5).map((finding) => <p key={finding.code + (finding.componentId ?? '')} className="mt-1 text-[9px] text-amber-200">{finding.severity.toUpperCase()}: {finding.message}</p>)}<p className="mt-1 text-[8px] text-slate-500">{evidenceReview.disclaimer}</p></div><p className="mt-2 text-[9px] text-amber-300">Read-only GLB inventory. Isolation hides other meshes; it does not identify structural function or prove fabrication validity.</p></>}</div><div className="border-t border-slate-800 pt-3"><label className="mb-2 block text-[11px] font-semibold text-slate-200">Interior deck</label><div className="grid grid-cols-2 gap-2">{(['bridge', 'habitation', 'engineering', 'cargo'] as Deck[]).map((d) => <button key={d} onClick={() => { setDeck(d); setMode('interior'); setBlueprints(false); }} className={`rounded-lg border px-2 py-2 text-[10px] capitalize ${mode === 'interior' && deck === d ? 'border-cyan-400/60 bg-cyan-500/10 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>{d}</button>)}</div><p className="mt-2 text-[10px] text-slate-500">{deckNames[deck]}</p><button type="button" disabled={Boolean(modelData)} title={modelData ? 'Imported GLB collision-safe walking is not yet implemented.' : 'Walk the procedural concept interior.'} onClick={() => { setMode('interior'); setBlueprints(false); setFirstPerson((v) => !v); }} aria-pressed={firstPerson} className="mt-2 w-full rounded-lg border border-cyan-800/60 px-3 py-2 text-[10px] text-cyan-200 disabled:cursor-not-allowed disabled:opacity-40">{firstPerson ? 'Disable first-person navigation' : 'Enable first-person navigation'}</button><p className="mt-1 text-[10px] text-slate-500">{modelData ? 'Imported GLB: room focus and inspection are available; collision-safe walking is disabled until transformed walkable volumes and obstacle checks are implemented.' : 'Procedural concept interior; movement is bounded to a deck corridor.'}</p></div>
            <div className="border-t border-slate-800 pt-3"><label htmlFor="aether-scale" className="mb-2 block text-[11px] font-semibold text-slate-200">Drawing scale</label><select id="aether-scale" value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200">{SCALES.map((s) => <option key={s} value={s}>1:{s}</option>)}</select></div>
            <button onClick={() => { setBlueprints(true); setDrawing('top'); }} className="flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-700/60 bg-cyan-500/10 px-3 py-2.5 text-xs font-semibold text-cyan-200"><Ruler className="h-4 w-4" />Open engineering blueprints</button>
            <div className="rounded-lg border border-amber-700/40 bg-amber-950/20 p-3 text-[10px] leading-relaxed text-amber-200"><strong>Concept model — not certified CAD.</strong><br />Blueprints become true-to-scale engineering drawings after a dimensioned STEP/GLB/CAD model is imported and checked.</div>
            <FleetCadAssociationPanel
              modelName={modelName}
              modelData={modelData}
              vesselId={selectedAegisVesselId}
              geometry={geometryMetrics ? {
                topology: geometryMetrics.topology,
                enclosedVolumeUnits3: geometryMetrics.enclosedVolumeUnits3,
                surfaceCentroid: geometryMetrics.surfaceCentroid,
                overlapCandidateCount: geometryMetrics.overlapCandidates.length,
                review: geometryMetrics.review,
              } : null}
              components={componentManifest.map((part) => ({
                id: part.id, name: part.name, path: part.path, vertices: part.vertices, triangles: part.triangles,
              }))}
            /><div className="border-t border-slate-800 pt-3"><SpacecraftEngineeringWorkbench /></div>
          </aside>
        </div>
        <footer className="flex flex-wrap justify-between gap-2 border-t border-slate-800 px-4 py-2.5 text-[10px] text-slate-500"><span>Interactive prototype · responsive browser controls</span><span>3D + interior + cutaway + exploded + SVG blueprint export</span></footer>
      </section>
    </div>
  );
}
