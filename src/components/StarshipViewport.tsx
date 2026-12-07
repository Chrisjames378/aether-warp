import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Flame,
  Grid,
  Layers,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { FaultScenarioId, LiveFlightState } from '../shared/warpTypes';
import { formatAstronomicalDistance, formatWarpVelocityUnit } from '../utils/warpPhysics';

export type CameraPreset = 'full' | 'rings' | 'gravity' | 'bow';

interface StarshipViewportProps {
  warpSpeed: number;
  cameraPreset: CameraPreset;
  onSelectPreset: (preset: CameraPreset) => void;
  shieldThicknessCm?: number;
  simConfidencePct?: number;
  hawkingBubbleTempK?: number;
  distanceKm?: number;
  distanceMiles?: number;
  speedKph?: number;
  speedMph?: number;
  bowShockFluxWm2?: number;
  activeFault?: FaultScenarioId;
  faultTitle?: string | null;
  flightState?: LiveFlightState;
}

const _camTargetPos = new THREE.Vector3(11.5, 5.2, 13.5);
const _lookTargetPos = new THREE.Vector3(0, 0, 0);

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function StarshipViewport({
  warpSpeed,
  cameraPreset,
  onSelectPreset,
  shieldThicknessCm = 12,
  simConfidencePct = 85,
  hawkingBubbleTempK = 20.6,
  distanceKm = 0,
  distanceMiles = 0,
  speedKph = 0,
  speedMph = 0,
  bowShockFluxWm2 = 0,
  activeFault = 'NONE',
  faultTitle = null,
  flightState,
}: StarshipViewportProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const warpSpeedRef = useRef(warpSpeed);
  const shieldThicknessRef = useRef(shieldThicknessCm);
  const activeFaultRef = useRef<FaultScenarioId>(activeFault);
  const transitionActiveRef = useRef(true);
  const showBubbleRef = useRef(true);
  const showBowFluxRef = useRef(true);
  const autoRotateRef = useRef(false);
  const wireframeRef = useRef(false);
  const [hudExpanded, setHudExpanded] = useState(true);
  const [showBubble, setShowBubble] = useState(true);
  const [showBowFlux, setShowBowFlux] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [wireframeMode, setWireframeMode] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    warpSpeedRef.current = warpSpeed;
  }, [warpSpeed]);

  useEffect(() => {
    shieldThicknessRef.current = shieldThicknessCm;
  }, [shieldThicknessCm]);

  useEffect(() => {
    activeFaultRef.current = activeFault;
  }, [activeFault]);

  useEffect(() => {
    showBubbleRef.current = showBubble;
  }, [showBubble]);

  useEffect(() => {
    showBowFluxRef.current = showBowFlux;
  }, [showBowFlux]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    wireframeRef.current = wireframeMode;
  }, [wireframeMode]);

  useEffect(() => {
    transitionActiveRef.current = true;
    if (cameraPreset === 'full') {
      _camTargetPos.set(11.5, 5.2, 13.5);
      _lookTargetPos.set(0, 0, 0);
    } else if (cameraPreset === 'rings') {
      _camTargetPos.set(6.4, 2.5, 7.4);
      _lookTargetPos.set(0, 0, -0.6);
    } else if (cameraPreset === 'bow') {
      _camTargetPos.set(4.8, 2.1, 9.6);
      _lookTargetPos.set(0, 0, 5.4);
    } else {
      _camTargetPos.set(4.5, 1.9, 4.9);
      _lookTargetPos.set(0, 0, 0.4);
    }
  }, [cameraPreset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || 640;
    const height = container.clientHeight || 480;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL context unavailable on this device.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x03050c);
    scene.fog = new THREE.FogExp2(0x03050c, 0.011);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 220);
    camera.position.copy(_camTargetPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5.5;
    controls.maxDistance = 28;

    const handleControlStart = () => {
      transitionActiveRef.current = false;
    };
    controls.addEventListener('start', handleControlStart);

    // Three-point + hemisphere studio rig
    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x0f172a, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
    keyLight.position.set(12, 16, 10);
    scene.add(keyLight);

    const rimLightCyan = new THREE.PointLight(0x06b6d4, 4.0, 28);
    rimLightCyan.position.set(0, 4, -4);
    scene.add(rimLightCyan);

    const rimLightAmber = new THREE.PointLight(0xf59e0b, 3.2, 24);
    rimLightAmber.position.set(0, -4, 4);
    scene.add(rimLightAmber);

    // Composite Alcubierre-Lentz Starship Group
    const shipGroup = new THREE.Group();
    scene.add(shipGroup);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeos.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposableMats.push(m);
      return m;
    };

    const hullMaterial = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.88,
        roughness: 0.22,
      }),
    );
    const darkArmorMaterial = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.55,
        roughness: 0.52,
      }),
    );
    const habRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.72,
        roughness: 0.3,
      }),
    );

    // 1. Central Titanium Spine
    const spineGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.78, 10.5, 32));
    spineGeo.rotateX(Math.PI / 2);
    shipGroup.add(new THREE.Mesh(spineGeo, hullMaterial));

    // 2. Hafnium Carbide Forward Parabolic Deflector Nose
    const noseGeo = trackGeo(new THREE.ConeGeometry(0.95, 2.4, 32));
    noseGeo.rotateX(Math.PI / 2);
    const noseMesh = new THREE.Mesh(noseGeo, darkArmorMaterial);
    noseMesh.position.z = 6.2;
    shipGroup.add(noseMesh);

    const tipGeo = trackGeo(new THREE.SphereGeometry(0.22, 16, 16));
    const tipMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    const tipMesh = new THREE.Mesh(tipGeo, tipMat);
    tipMesh.position.z = 7.4;
    shipGroup.add(tipMesh);

    // 2b. Magnetic Plasma Bow-Shock Deflector Corona (ahead of HfC shield cone)
    const bowShockGeo = trackGeo(new THREE.ConeGeometry(2.15, 3.1, 32, 1, true));
    bowShockGeo.rotateX(Math.PI / 2);
    const bowShockMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        wireframe: true,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
    );
    const bowShockMesh = new THREE.Mesh(bowShockGeo, bowShockMat);
    bowShockMesh.position.z = 7.05;
    shipGroup.add(bowShockMesh);

    // 3. Aft Magnetic Nozzle & Fusion Core Plume
    const bellGeo = trackGeo(
      new THREE.CylinderGeometry(0.55, 1.15, 1.8, 32, 1, true),
    );
    bellGeo.rotateX(Math.PI / 2);
    const engineBell = new THREE.Mesh(bellGeo, darkArmorMaterial);
    engineBell.position.z = -5.9;
    shipGroup.add(engineBell);

    const plumeGeo = trackGeo(new THREE.SphereGeometry(0.55, 24, 24));
    const plumeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    const plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
    plumeMesh.position.z = -6.1;
    shipGroup.add(plumeMesh);

    // 4. Radial Radiator Fins
    const finGeo = trackGeo(new THREE.BoxGeometry(0.08, 1.85, 2.6));
    for (let i = 0; i < 4; i++) {
      const finGroup = new THREE.Group();
      const finMesh = new THREE.Mesh(finGeo, darkArmorMaterial);
      finMesh.position.set(0, 1.25, -3.5);
      finGroup.add(finMesh);
      finGroup.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
      shipGroup.add(finGroup);
    }

    // 5. 1.00g Centrifugal Habitat Ring
    const gravityRingGroup = new THREE.Group();
    gravityRingGroup.position.z = 0.5;
    shipGroup.add(gravityRingGroup);

    const habTorusGeo = trackGeo(new THREE.TorusGeometry(2.35, 0.28, 20, 64));
    gravityRingGroup.add(new THREE.Mesh(habTorusGeo, habRingMat));

    const habWireGeo = trackGeo(new THREE.TorusGeometry(2.35, 0.295, 12, 64));
    const habWireMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        wireframe: true,
        transparent: true,
        opacity: 0.32,
      }),
    );
    gravityRingGroup.add(new THREE.Mesh(habWireGeo, habWireMat));

    const spokeGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 4.6, 12));
    for (let i = 0; i < 4; i++) {
      const spoke = new THREE.Mesh(spokeGeo, darkArmorMaterial);
      spoke.rotation.z = (i * Math.PI) / 2;
      gravityRingGroup.add(spoke);
    }

    // 6. Dual Counter-Rotating REBCO Superconducting Warp Rings
    const warpRing1Group = new THREE.Group();
    warpRing1Group.position.z = 2.6;
    shipGroup.add(warpRing1Group);

    const warpRing1Mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x06b6d4,
        emissive: 0x06b6d4,
        emissiveIntensity: 1.6,
        metalness: 0.9,
        roughness: 0.16,
      }),
    );
    warpRing1Group.add(
      new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(3.85, 0.16, 24, 96)),
        warpRing1Mat,
      ),
    );

    const nodeGeo = trackGeo(new THREE.SphereGeometry(0.21, 12, 12));
    const nodeMat1 = trackMat(new THREE.MeshBasicMaterial({ color: 0x67e8f9 }));
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const node = new THREE.Mesh(nodeGeo, nodeMat1);
      node.position.set(Math.cos(angle) * 3.85, Math.sin(angle) * 3.85, 0);
      warpRing1Group.add(node);
    }

    const warpRing2Group = new THREE.Group();
    warpRing2Group.position.z = -2.1;
    shipGroup.add(warpRing2Group);

    const warpRing2Mat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.5,
        metalness: 0.9,
        roughness: 0.18,
      }),
    );
    warpRing2Group.add(
      new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(4.15, 0.18, 24, 96)),
        warpRing2Mat,
      ),
    );

    const nodeMat2 = trackMat(new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const node = new THREE.Mesh(nodeGeo, nodeMat2);
      node.position.set(Math.cos(angle) * 4.15, Math.sin(angle) * 4.15, 0);
      warpRing2Group.add(node);
    }

    // 7. Alcubierre-Lentz Soliton Bubble Envelope
    const bubbleGeo = trackGeo(new THREE.SphereGeometry(5.6, 36, 24));
    bubbleGeo.scale(0.88, 0.88, 1.58);
    const bubbleMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        wireframe: true,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      }),
    );
    const warpBubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    shipGroup.add(warpBubble);

    // 8. Relativistic Starfield
    const starCount = 1200;
    const starGeo = trackGeo(new THREE.BufferGeometry());
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 140;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 140;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 160;
      const tint = Math.random();
      if (tint > 0.72) {
        starColors[i * 3] = 0.4;
        starColors[i * 3 + 1] = 0.9;
        starColors[i * 3 + 2] = 1.0;
      } else if (tint > 0.48) {
        starColors[i * 3] = 0.96;
        starColors[i * 3 + 1] = 0.76;
        starColors[i * 3 + 2] = 0.35;
      } else {
        starColors[i * 3] = 0.92;
        starColors[i * 3 + 1] = 0.95;
        starColors[i * 3 + 2] = 1.0;
      }
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.24,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
      }),
    );
    const starField = new THREE.Points(starGeo, starMat);
    starField.frustumCulled = false;
    scene.add(starField);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => handleResize())
        : null;
    resizeObserver?.observe(container);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL rendering context paused.');
    };
    const handleContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      handleContextRestored,
    );

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext | null;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const cFactor = warpSpeedRef.current;
      const normalizedWarp = (cFactor - 1) / 49;

      gravityRingGroup.rotation.z += delta * 1.1;

      const ringSpeed = 1.2 + normalizedWarp * 14.0;
      warpRing1Group.rotation.z += delta * ringSpeed;
      warpRing2Group.rotation.z -= delta * ringSpeed * 1.12;

      const glow = 1.1 + normalizedWarp * 3.8 + Math.sin(elapsed * 5.0) * 0.2;
      warpRing1Mat.emissiveIntensity = glow;
      warpRing2Mat.emissiveIntensity = glow;
      rimLightCyan.intensity = 2.5 + normalizedWarp * 6.5;
      rimLightAmber.intensity = 2.0 + normalizedWarp * 5.0;

      // Dynamic HfC forward parabolic deflector thickness, plasma bow-shock corona & wireframe toggle
      const shieldScale = 0.88 + Math.min(40, Math.max(4, shieldThicknessRef.current)) / 95;
      noseMesh.scale.set(shieldScale, shieldScale, 1 + (shieldScale - 1) * 0.6);
      bowShockMesh.visible = showBowFluxRef.current;
      bowShockMesh.scale.set(
        shieldScale * (0.95 + normalizedWarp * 0.35),
        shieldScale * (0.95 + normalizedWarp * 0.35),
        1 + normalizedWarp * 0.3,
      );
      bowShockMesh.rotation.z = -elapsed * (0.8 + normalizedWarp * 2.2);
      const isFaulted = activeFaultRef.current !== 'NONE';
      bowShockMat.color.setHex(isFaulted ? 0xf43f5e : 0xf59e0b);
      bowShockMat.opacity = isFaulted
        ? 0.24 + Math.abs(Math.sin(elapsed * 12)) * 0.28
        : 0.1 + normalizedWarp * 0.32 + Math.sin(elapsed * 6) * 0.03;
      const wire = wireframeRef.current;
      if (hullMaterial.wireframe !== wire) {
        hullMaterial.wireframe = wire;
        darkArmorMaterial.wireframe = wire;
        habRingMat.wireframe = wire;
      }

      bubbleMat.opacity = 0.09 + normalizedWarp * 0.22 + Math.sin(elapsed * 4) * 0.02;
      warpBubble.visible = showBubbleRef.current;
      const squeeze = 1.0 - normalizedWarp * 0.14;
      warpBubble.scale.set(
        0.88 * squeeze,
        0.88 * squeeze,
        1.58 + normalizedWarp * 0.25,
      );
      warpBubble.rotation.z = elapsed * 0.12;
      shipGroup.position.y = Math.sin(elapsed * 1.5) * 0.1;
      controls.autoRotate = autoRotateRef.current;
      controls.autoRotateSpeed = 1.15;

      const posAttr = starGeo.getAttribute('position') as THREE.BufferAttribute;
      const starVelocity = 6 + cFactor * 2.2;
      for (let i = 0; i < starCount; i++) {
        let z = posAttr.getZ(i) - delta * starVelocity;
        if (z < -80) z = 80;
        posAttr.setZ(i, z);
      }
      posAttr.needsUpdate = true;

      if (transitionActiveRef.current) {
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          _camTargetPos.x,
          6,
          delta,
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          _camTargetPos.y,
          6,
          delta,
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          _camTargetPos.z,
          6,
          delta,
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          _lookTargetPos.x,
          6,
          delta,
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          _lookTargetPos.y,
          6,
          delta,
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          _lookTargetPos.z,
          6,
          delta,
        );
        if (camera.position.distanceTo(_camTargetPos) < 0.05) {
          transitionActiveRef.current = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored,
      );
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full min-h-[420px] lg:min-h-[540px] rounded-xl overflow-hidden bg-[#03050c] border border-slate-800">
      <div
        ref={mountRef}
        className="w-full h-full min-h-[420px] lg:min-h-[540px] cursor-crosshair active:cursor-grabbing"
      />

      {webglError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#060913]/95 text-center p-6">
          <Layers className="w-8 h-8 text-cyan-400 mb-3" />
          <p className="text-sm font-semibold text-slate-200">{webglError}</p>
          <p className="text-xs text-slate-400 mt-1">
            Physics telemetry and Hybrid AI agent cycles remain fully operational.
          </p>
        </div>
      )}

      {/* Top-Left Minimal Spec Readout (solid dark backing, no backdrop-blur over WebGL) */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="px-3 py-1.5 rounded-lg bg-[#060913]/90 border border-slate-800 text-xs font-mono text-slate-300 tabular-nums space-y-0.5">
          <div>
            <span className="text-cyan-400 font-semibold">Soliton CAD</span>
            <span className="mx-2 text-slate-600">·</span>
            <span>142m Hull</span>
            <span className="mx-2 text-slate-600">·</span>
            <span>{shieldThicknessCm} cm HfC</span>
            <span className="mx-2 text-slate-600">·</span>
            <span className={simConfidencePct === 100 ? 'text-emerald-400 font-semibold' : 'text-amber-300'}>
              Sim {simConfidencePct}%
            </span>
            <span className="mx-2 text-slate-600">·</span>
            <span>{hawkingBubbleTempK.toFixed(1)} K</span>
          </div>
          {(speedKph > 0 || distanceKm > 0) && (
            <div className="text-[10px] text-slate-400">
              <span>{formatWarpVelocityUnit(speedKph, 'kph')}</span>
              <span className="mx-1.5 text-slate-600">/</span>
              <span>{formatWarpVelocityUnit(speedMph, 'mph')}</span>
              {distanceKm > 0 && (
                <>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span>
                    Target {formatAstronomicalDistance(distanceKm, 'km')} (
                    {formatAstronomicalDistance(distanceMiles, 'mi')})
                  </span>
                </>
              )}
              {bowShockFluxWm2 > 0 && (
                <>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span className="text-amber-300">
                    ISM {(bowShockFluxWm2 / 1000).toFixed(1)} kW/m²
                  </span>
                </>
              )}
            </div>
          )}
          {flightState && (flightState.active || flightState.distanceCoveredKm > 0) && (
            <div className="text-[10px] text-emerald-300 flex items-center gap-1.5">
              <span>Flight {flightState.currentPhaseCode}</span>
              <span className="text-slate-600">·</span>
              <span>
                Covered {formatAstronomicalDistance(flightState.distanceCoveredKm, 'km')} (
                {formatAstronomicalDistance(flightState.distanceCoveredMiles, 'mi')})
              </span>
              <span className="text-slate-600">·</span>
              <span>{flightState.timeScale}x</span>
            </div>
          )}
          {activeFault !== 'NONE' && (
            <div className="text-[10px] text-rose-300 font-semibold flex items-center gap-1 pt-0.5">
              <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
              <span>FAULT ACTIVE: {faultTitle || activeFault}</span>
            </div>
          )}
        </div>
        <div className="px-2.5 py-1 rounded-lg bg-[#060913]/90 border border-slate-800 text-[11px] font-mono text-slate-400">
          Drag to orbit · Scroll to zoom
        </div>
      </div>

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-24px)] max-w-[820px] flex flex-col items-center z-10">
        <button
          type="button"
          onClick={() => setHudExpanded((v) => !v)}
          className="px-3 py-1 rounded-t-lg bg-[#060913]/95 border border-b-0 border-slate-800 text-[11px] font-mono text-slate-400 hover:text-slate-200 flex items-center gap-1.5 transition-colors"
        >
          {hudExpanded ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Viewport Controls</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Viewport Controls</span>
            </>
          )}
        </button>

        {hudExpanded && (
          <div className="w-full px-3 py-2 rounded-xl bg-[#060913]/95 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-[#0b1120] p-1 rounded-lg border border-slate-800">
              {(
                [
                  { id: 'full', label: 'Full Vessel' },
                  { id: 'rings', label: 'Warp Rings' },
                  { id: 'gravity', label: 'Gravity Ring' },
                  { id: 'bow', label: 'Deflector' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    transitionActiveRef.current = true;
                    onSelectPreset(preset.id);
                  }}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    cameraPreset === preset.id
                      ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowBubble((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-mono border flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                  showBubble
                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                    : 'bg-[#0b1120] text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {showBubble ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                <span>Bubble</span>
              </button>

              <button
                type="button"
                onClick={() => setShowBowFlux((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-mono border flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                  showBowFlux
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-[#0b1120] text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                <Flame className="w-3 h-3" />
                <span>Bow Flux</span>
              </button>

              <button
                type="button"
                onClick={() => setWireframeMode((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-mono border flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                  wireframeMode
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-[#0b1120] text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                <Grid className="w-3 h-3" />
                <span>Wire</span>
              </button>

              <button
                type="button"
                onClick={() => setAutoRotate((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-mono border flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                  autoRotate
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : 'bg-[#0b1120] text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                <RefreshCw className={`w-3 h-3 ${autoRotate ? 'animate-spin' : ''}`} />
                <span>Orbit</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  _camTargetPos.set(11.5, 5.2, 13.5);
                  _lookTargetPos.set(0, 0, 0);
                  transitionActiveRef.current = true;
                  onSelectPreset('full');
                }}
                aria-label="Reset camera view"
                className="p-1.5 rounded-md bg-[#0b1120] text-slate-400 hover:text-slate-200 border border-slate-800 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="text-xs font-mono text-amber-300 tabular-nums whitespace-nowrap">
              Toroid {(1420 + warpSpeed * 310).toLocaleString()} RPM
              <span className="mx-2 text-slate-600">·</span>
              Bubble {(warpSpeed * 0.98).toFixed(2)}c
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
