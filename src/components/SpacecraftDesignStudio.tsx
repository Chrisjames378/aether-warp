import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { validateCadUpload, validateGlbBinary, validateMeasuredGlbEnvelope, verifyCadMetadataForModel } from '../utils/spacecraftCad';
import { Download, Layers, Move3D, RotateCcw, Ruler, X } from 'lucide-react';

type ViewMode = 'exterior' | 'interior' | 'cutaway' | 'exploded';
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
  const [importError, setImportError] = useState('');
  const [dimensions, setDimensions] = useState({ lengthM: LENGTH, widthM: WIDTH, heightM: HEIGHT });
  const [dimensionSource, setDimensionSource] = useState<'nominal' | 'geometry-verified FreeCAD metadata'>('nominal');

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
    if (modelData) {
      const loader = new GLTFLoader();
      loader.parse(modelData, '', (gltf) => {
        importedRoot.add(gltf.scene);
        const bounds = new THREE.Box3().setFromObject(gltf.scene);
        const size = bounds.getSize(new THREE.Vector3());
        const center = bounds.getCenter(new THREE.Vector3());
        gltf.scene.position.sub(center);
        const maxDimension = Math.max(size.x, size.y, size.z, 1);
        camera.position.set(maxDimension * 1.8, maxDimension * 1.1, maxDimension * 2.1);
        controls.target.set(0, 0, 0);
        controls.maxDistance = maxDimension * 8;
        controls.minDistance = Math.max(maxDimension * 0.015, 0.1);
        controls.update();
      }, (error) => setImportError(error instanceof Error ? error.message : 'The GLB could not be parsed.'));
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
          const nextX = THREE.MathUtils.clamp(camera.position.x + movement.x, -2.25, 2.25);
          const nextZ = THREE.MathUtils.clamp(camera.position.z + movement.z, -11, 11);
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
  }, [isOpen, blueprints, mode, deck, autoRotate, modelData, firstPerson]);

  const drawingData = useMemo(() => {
    const dims = drawing === 'front' ? [dimensions.widthM, dimensions.heightM] : drawing === 'side' ? [dimensions.lengthM, dimensions.heightM] : [dimensions.lengthM, dimensions.widthM];
    const factor = 190 / Math.max(...dims);
    return { w: dims[0] * factor, h: dims[1] * factor, factor, x: (500 - dims[0] * factor) / 2, y: (300 - dims[1] * factor) / 2 };
  }, [drawing, scale, dimensions]);

  const handleMetadataFile = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json') || file.size > 1024 * 1024) {
      setImportError('Choose a FreeCAD dimensions JSON sidecar no larger than 1 MB.');
      return;
    }
    try {
      if (!modelData || !modelName) throw new Error('Import the matching GLB model first, then select its companion JSON sidecar.');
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

  const handleCadFile = async (file?: File) => {
    if (!file) return;
    const validation = validateCadUpload(file);
    if (!validation.valid) { setImportError(validation.reason); return; }
    try {
      const buffer = await file.arrayBuffer();
      const binaryCheck = validateGlbBinary(buffer);
      if (!binaryCheck.valid) { setImportError(binaryCheck.reason); return; }
      setModelData(buffer);
      setModelName(file.name);
      // A newly selected model must never inherit the previous model's verified envelope.
      setDimensions({ lengthM: LENGTH, widthM: WIDTH, heightM: HEIGHT });
      setDimensionSource('nominal');
      setImportError('');
      setMode('exterior');
      setBlueprints(false);
    } catch {
      setImportError('Could not read the selected GLB file.');
    }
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
          {(['exterior', 'interior', 'cutaway', 'exploded'] as ViewMode[]).map((v) => <button key={v} type="button" onClick={() => { setMode(v); setBlueprints(false); }} className={`rounded-lg border px-3 py-2 text-[11px] capitalize ${mode === v && !blueprints ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>{v === 'cutaway' ? 'Hull cutaway' : v === 'exploded' ? 'Exploded view' : v}</button>)}
          <button type="button" onClick={() => setBlueprints((v) => !v)} className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-[11px] text-slate-300"><Ruler className="h-3.5 w-3.5" />{blueprints ? 'Back to 3D' : 'Scaled blueprints'}</button>
          {!blueprints && mode === 'interior' && <button type="button" aria-pressed={firstPerson} onClick={() => setFirstPerson((v) => !v)} className={`rounded-lg border px-3 py-2 text-[11px] ${firstPerson ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>{firstPerson ? 'Exit walk mode' : 'Walk interior · WASD'}</button>}
          {!blueprints && <button type="button" onClick={() => setAutoRotate((v) => !v)} className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-[11px] text-cyan-200"><RotateCcw className="h-3.5 w-3.5" />{autoRotate ? 'Stop orbit' : '360° auto orbit'}</button>}
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_290px]">
          <main className="relative min-h-[390px] bg-[#050b15] lg:min-h-[560px]">
            {blueprints ? <div className="h-full p-3 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div className="flex gap-2">{(['top', 'side', 'front'] as Drawing[]).map((v) => <button key={v} onClick={() => setDrawing(v)} className={`rounded border px-3 py-1.5 text-xs uppercase ${drawing === v ? 'border-cyan-400 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>{v} view</button>)}</div><button onClick={downloadSvg} className="flex items-center gap-1.5 rounded-lg bg-cyan-500/15 px-3 py-2 text-xs text-cyan-200"><Download className="h-3.5 w-3.5" />Export SVG</button></div>
              <svg id="aether-warp-blueprint" viewBox="0 0 500 300" className="h-[340px] w-full rounded-xl border border-cyan-900/50 bg-[#061522] sm:h-[450px]" role="img" aria-label={`Spacecraft ${drawing} blueprint at 1 to ${scale}`}>
                <defs><pattern id="aether-grid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#16435b" strokeWidth=".6" /></pattern></defs><rect width="500" height="300" fill="url(#aether-grid)" />
                <g fill="none" stroke="#70d8f4" strokeWidth="1.6">
                  {drawing === 'top' && <><path d={`M250 ${drawingData.y} L${drawingData.x + drawingData.w * .65} ${drawingData.y + drawingData.h * .3} L${drawingData.x + drawingData.w} ${drawingData.y + drawingData.h * .4} V${drawingData.y + drawingData.h * .6} L${drawingData.x + drawingData.w * .65} ${drawingData.y + drawingData.h * .7} L250 ${drawingData.y + drawingData.h} L${drawingData.x + drawingData.w * .35} ${drawingData.y + drawingData.h * .7} L${drawingData.x} ${drawingData.y + drawingData.h * .6} V${drawingData.y + drawingData.h * .4} L${drawingData.x + drawingData.w * .35} ${drawingData.y + drawingData.h * .3} Z`} /><path d={`M250 ${drawingData.y}V${drawingData.y + drawingData.h}`} strokeDasharray="4 4" /></>}
                  {drawing === 'side' && <><path d={`M${drawingData.x} 155 L${drawingData.x + drawingData.w * .12} ${drawingData.y + drawingData.h * .25} L${drawingData.x + drawingData.w * .84} ${drawingData.y + drawingData.h * .25} L${drawingData.x + drawingData.w} 155 L${drawingData.x + drawingData.w * .84} ${drawingData.y + drawingData.h * .8} L${drawingData.x + drawingData.w * .12} ${drawingData.y + drawingData.h * .8} Z`} /><path d={`M${drawingData.x + drawingData.w * .3} ${drawingData.y + drawingData.h * .25}V${drawingData.y + drawingData.h * .8} M${drawingData.x + drawingData.w * .6} ${drawingData.y + drawingData.h * .25}V${drawingData.y + drawingData.h * .8}`} strokeDasharray="3 3" /></>}
                  {drawing === 'front' && <><ellipse cx="250" cy="150" rx={drawingData.w / 2} ry={drawingData.h / 2} /><circle cx="250" cy="150" r={Math.min(drawingData.w, drawingData.h) * .28} /><path d="M250 35V265 M80 150H420" strokeDasharray="4 4" /></>}
                  <path d={`M${drawingData.x} ${drawingData.y - 12}V${drawingData.y + drawingData.h + 12} M${drawingData.x + drawingData.w} ${drawingData.y - 12}V${drawingData.y + drawingData.h + 12} M${drawingData.x} ${drawingData.y - 8}H${drawingData.x + drawingData.w}`} strokeWidth=".8" />
                </g>
                <g fill="#a5e9fa" fontFamily="monospace" fontSize="9"><text x="16" y="20">AETHER WARP · {drawing.toUpperCase()} ORTHOGRAPHIC</text><text x="16" y="286">${dimensionSource === 'nominal' ? 'NOMINAL' : 'IMPORTED'} ENVELOPE ${dimensions.lengthM} m × ${dimensions.widthM} m × ${dimensions.heightM} m</text><text x="400" y="20">1:{scale}</text><text x="400" y="286">CONCEPT</text></g>
              </svg>
              <p className="mt-2 text-[10px] text-amber-300">Concept drawing only. Scale is a reference ratio; validate the imported CAD geometry and dimensions before engineering or fabrication use.</p>
            </div> : <><div ref={mount} className="absolute inset-0" />{graphicsError && <div className="absolute inset-0 grid place-items-center p-8 text-center text-sm text-amber-200">{graphicsError}</div>}<div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-slate-700 bg-slate-950/85 px-3 py-2 text-[10px] font-mono text-cyan-100">{mode === 'interior' && firstPerson ? 'WASD / ARROWS · MOVE · DRAG TO LOOK · BOUNDED DECK WALK' : 'ORBIT · DRAG TO ROTATE · SCROLL TO ZOOM · RIGHT-DRAG TO PAN'}</div><div className="absolute bottom-3 left-3 rounded-lg border border-cyan-800 bg-slate-950/90 px-3 py-2 text-[10px] text-cyan-200">{mode === 'interior' ? deckNames[deck] : mode === 'cutaway' ? 'Hull transparent · interior systems exposed' : mode === 'exploded' ? 'Hull · propulsion · field rings · structural assemblies' : 'Exterior digital twin · all sides accessible'}</div></>}
          </main>
          <aside className="space-y-4 border-t border-slate-800 bg-[#0a1220] p-4 lg:border-l lg:border-t-0">
            <div><h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-slate-200"><Layers className="h-4 w-4 text-cyan-300" />Inspection controls</h3><p className="text-xs text-slate-400">Model envelope: {dimensions.lengthM} m × {dimensions.widthM} m × {dimensions.heightM} m</p><p className="mt-1 text-[10px] text-slate-500">Dimensions: {dimensionSource}</p><p className="mt-1 text-[10px] text-slate-500">Orbit around the entire hull and zoom in to inspect assemblies.</p></div>
            <div className="border-t border-slate-800 pt-3"><label className="mb-2 block text-[11px] font-semibold text-slate-200">Import engineering model (GLB)</label><input type="file" accept=".glb,model/gltf-binary" onChange={(event) => void handleCadFile(event.target.files?.[0])} className="block w-full text-[10px] text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-cyan-500/15 file:px-2 file:py-1.5 file:text-cyan-200"/><p className="mt-1 text-[10px] text-slate-500">Binary glTF only · max 100 MB · export from Blender.</p><label className="mt-2 block text-[11px] font-semibold text-slate-200">FreeCAD dimensions sidecar (.json)</label><input type="file" accept=".json,application/json" onChange={(event) => void handleMetadataFile(event.target.files?.[0])} className="block w-full text-[10px] text-slate-300 file:mr-2 file:rounded file:border-0 file:bg-cyan-500/15 file:px-2 file:py-1.5 file:text-cyan-200" />{modelName && <p className="mt-1 break-all text-[10px] text-emerald-300">Loaded: {modelName}</p>}{importError && <p role="alert" className="mt-1 text-[10px] text-rose-300">{importError}</p>}{modelName && <button onClick={() => { setModelData(null); setModelName(''); setDimensions({ lengthM: LENGTH, widthM: WIDTH, heightM: HEIGHT }); setDimensionSource('nominal'); setImportError(''); }} className="mt-2 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300">Remove imported model</button>}</div><div className="border-t border-slate-800 pt-3"><label className="mb-2 block text-[11px] font-semibold text-slate-200">Interior deck</label><div className="grid grid-cols-2 gap-2">{(['bridge', 'habitation', 'engineering', 'cargo'] as Deck[]).map((d) => <button key={d} onClick={() => { setDeck(d); setMode('interior'); setBlueprints(false); }} className={`rounded-lg border px-2 py-2 text-[10px] capitalize ${mode === 'interior' && deck === d ? 'border-cyan-400/60 bg-cyan-500/10 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>{d}</button>)}</div><p className="mt-2 text-[10px] text-slate-500">{deckNames[deck]}</p><button type="button" onClick={() => { setMode('interior'); setBlueprints(false); setFirstPerson((v) => !v); }} aria-pressed={firstPerson} className="mt-2 w-full rounded-lg border border-cyan-800/60 px-3 py-2 text-[10px] text-cyan-200">{firstPerson ? 'Disable first-person navigation' : 'Enable first-person navigation'}</button><p className="mt-1 text-[10px] text-slate-500">Procedural concept interior; movement is bounded to a deck corridor. Imported GLB interiors are not automatically walkable.</p></div>
            <div className="border-t border-slate-800 pt-3"><label htmlFor="aether-scale" className="mb-2 block text-[11px] font-semibold text-slate-200">Drawing scale</label><select id="aether-scale" value={scale} onChange={(e) => setScale(Number(e.target.value))} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200">{SCALES.map((s) => <option key={s} value={s}>1:{s}</option>)}</select></div>
            <button onClick={() => { setBlueprints(true); setDrawing('top'); }} className="flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-700/60 bg-cyan-500/10 px-3 py-2.5 text-xs font-semibold text-cyan-200"><Ruler className="h-4 w-4" />Open engineering blueprints</button>
            <div className="rounded-lg border border-amber-700/40 bg-amber-950/20 p-3 text-[10px] leading-relaxed text-amber-200"><strong>Concept model — not certified CAD.</strong><br />Blueprints become true-to-scale engineering drawings after a dimensioned STEP/GLB/CAD model is imported and checked.</div>
          </aside>
        </div>
        <footer className="flex flex-wrap justify-between gap-2 border-t border-slate-800 px-4 py-2.5 text-[10px] text-slate-500"><span>Interactive prototype · responsive browser controls</span><span>3D + interior + cutaway + exploded + SVG blueprint export</span></footer>
      </section>
    </div>
  );
}
