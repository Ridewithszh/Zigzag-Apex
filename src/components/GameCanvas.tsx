import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Heading, MultiplayerPlayerState, ZigzagLevel } from '../game/types.ts';
import { soundEngine } from '../utils/audio.ts';

export interface HudSnapshot {
  progressPct: number;
  elapsedMs: number;
  score: number;
  moves: number;
  shields: number;
  maxShields: number;
  boostCharge: number;
  isBoosting: boolean;
  gemsCollected: number;
  combo: number;
  currentLane: 0 | 1;
  hintActive: boolean;
  bannerText: string | null;
}

export interface GameCanvasHandle {
  triggerTurn: (side?: 'LEFT' | 'RIGHT') => void;
  triggerLaneSwitch: () => void;
  triggerBoost: () => void;
  activateHint: () => void;
  resetRun: () => void;
}

interface GameCanvasProps {
  level: ZigzagLevel;
  paused: boolean;
  proMode: boolean;
  isMultiplayer: boolean;
  rivals: MultiplayerPlayerState[];
  onHudUpdate: (hud: HudSnapshot) => void;
  onProgressSync?: (progressPct: number, finished: boolean, timeMs: number, mistakes: number) => void;
  onLevelComplete: (stats: { timeMs: number; moves: number; score: number; gemsCollected: number; mistakes: number }) => void;
  onGameOver: (stats: { progressPct: number; timeMs: number; moves: number; score: number }) => void;
}

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const HEADING_VEC: Record<Heading, { dx: number; dz: number }> = {
  NE: { dx: 0, dz: -1 },
  SE: { dx: 1, dz: 0 },
  SW: { dx: 0, dz: 1 },
  NW: { dx: -1, dz: 0 },
};

const CELL_SIZE = 2.6;
const LANE_SPREAD = 0.56;

// Module-level reusable math helpers (zero GC inside render loop)
const _camTarget = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _orbPos = new THREE.Vector3();

function gridToWorld(gx: number, gy: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(gx * CELL_SIZE, 0, gy * CELL_SIZE);
}

function getLaneOffset3D(heading: Heading, lane: number): { ox: number; oz: number } {
  const v = HEADING_VEC[heading];
  const perpX = -v.dz;
  const perpZ = v.dx;
  const shift = (lane - 0.5) * 2 * LANE_SPREAD;
  return { ox: perpX * shift, oz: perpZ * shift };
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const GameCanvas = React.forwardRef<GameCanvasHandle, GameCanvasProps>(function GameCanvas(
  { level, paused, proMode, isMultiplayer, rivals, onHudUpdate, onProgressSync, onLevelComplete, onGameOver },
  ref,
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  const rivalsRef = useRef<MultiplayerPlayerState[]>(rivals);
  rivalsRef.current = rivals;

  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const proModeRef = useRef(proMode);
  proModeRef.current = proMode;

  const callbacksRef = useRef({
    onHudUpdate,
    onProgressSync,
    onLevelComplete,
    onGameOver,
  });
  callbacksRef.current = { onHudUpdate, onProgressSync, onLevelComplete, onGameOver };

  const levelRef = useRef(level);
  levelRef.current = level;

  const simRef = useRef({
    nodeIdx: 0,
    segmentT: 0,
    lane: 0 as 0 | 1,
    visualLane: 0,
    turnBufferTimer: 0,
    turnBufferSide: undefined as 'LEFT' | 'RIGHT' | undefined,
    turnedThisNode: false,
    boostCharge: 0,
    boostTimer: 0,
    unlockedGates: new Set<number>(),
    collectedGems: new Set<string>(),
    shatteredBarriers: new Set<number>(),
    checkpointNodeIdx: 0,
    shields: proMode ? 1 : 3,
    maxShields: proMode ? 1 : 3,
    moves: 0,
    mistakes: 0,
    gemsCollected: 0,
    combo: 0,
    score: 0,
    elapsedMs: 0,
    hitstopTimer: 0,
    shakeTimer: 0,
    shakeIntensity: 0,
    respawnFreezeTimer: 0.45,
    hintTimer: 0,
    bannerText: null as string | null,
    bannerTimer: 0,
    finished: false,
    failed: false,
    lastHudPush: 0,
    lastNetSync: 0,
    pendingBurst: null as { x: number; y: number; z: number; color: number; count: number } | null,
  });

  const resetSimulation = () => {
    const curLevel = levelRef.current;
    const maxShields = proModeRef.current ? 1 : 3;
    simRef.current = {
      nodeIdx: 0,
      segmentT: 0,
      lane: 0,
      visualLane: 0,
      turnBufferTimer: 0,
      turnBufferSide: undefined,
      turnedThisNode: false,
      boostCharge: curLevel.levelNumber >= 150 ? 35 : 0,
      boostTimer: 0,
      unlockedGates: new Set<number>(),
      collectedGems: new Set<string>(),
      shatteredBarriers: new Set<number>(),
      checkpointNodeIdx: 0,
      shields: maxShields,
      maxShields,
      moves: 0,
      mistakes: 0,
      gemsCollected: 0,
      combo: 0,
      score: 0,
      elapsedMs: 0,
      hitstopTimer: 0,
      shakeTimer: 0,
      shakeIntensity: 0,
      respawnFreezeTimer: 0.45,
      hintTimer: 0,
      bannerText: proModeRef.current
        ? 'PRO MODE ACTIVE'
        : curLevel.levelNumber === 1
          ? 'TAP TO TURN AT RINGS · SWIPE TO SWITCH LANES'
          : null,
      bannerTimer: proModeRef.current ? 1.4 : curLevel.levelNumber === 1 ? 4.2 : 0,
      finished: false,
      failed: false,
      lastHudPush: 0,
      lastNetSync: 0,
      pendingBurst: null,
    };
  };

  useEffect(() => {
    resetSimulation();
  }, [level.seed, level.levelNumber, proMode]);

  const handleTurnAction = (side?: 'LEFT' | 'RIGHT') => {
    const s = simRef.current;
    if (pausedRef.current || s.finished || s.failed) return;
    s.turnBufferTimer = proModeRef.current ? 0.2 : 0.32;
    s.turnBufferSide = side;
    s.moves += 1;
  };

  const handleLaneSwitchAction = () => {
    const s = simRef.current;
    if (pausedRef.current || s.finished || s.failed) return;
    s.lane = s.lane === 0 ? 1 : 0;
    s.moves += 1;
    soundEngine.playLaneSwitch();
  };

  const handleBoostAction = () => {
    const s = simRef.current;
    if (pausedRef.current || s.finished || s.failed) return;
    if (s.boostCharge >= 100 && s.boostTimer <= 0) {
      s.boostCharge = 0;
      s.boostTimer = 2.6;
      s.moves += 1;
      s.shakeTimer = 0.16;
      s.shakeIntensity = 0.25;
      s.bannerText = 'OVERDRIVE BOOST';
      s.bannerTimer = 1.2;
      soundEngine.playBoost();
    }
  };

  const handleHintAction = () => {
    const s = simRef.current;
    s.hintTimer = 6.0;
    s.bannerText = 'SAFE 3D ROUTE HIGHLIGHTED';
    s.bannerTimer = 1.6;
  };

  useImperativeHandle(ref, () => ({
    triggerTurn: handleTurnAction,
    triggerLaneSwitch: handleLaneSwitchAction,
    triggerBoost: handleBoostAction,
    activateHint: handleHintAction,
    resetRun: resetSimulation,
  }));

  // Keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current || e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === ' ' || key === 'enter') {
        e.preventDefault();
        handleTurnAction();
      } else if (key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        handleTurnAction('LEFT');
      } else if (key === 'arrowright' || key === 'd') {
        e.preventDefault();
        handleTurnAction('RIGHT');
      } else if (key === 'arrowup' || key === 'arrowdown' || key === 'w' || key === 's' || key === 'shift') {
        e.preventDefault();
        handleLaneSwitchAction();
      } else if (key === 'e' || key === 'b') {
        e.preventDefault();
        handleBoostAction();
      } else if (key === 'h') {
        e.preventDefault();
        handleHintAction();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Three.js WebGL 3D Scene Lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 1, container.clientHeight || 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => {
      setWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090e17);
    scene.fog = new THREE.FogExp2(0x090e17, 0.022);

    // Studio Environment Map (RoomEnvironment) for PBR metals & crystals
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const aspect = (container.clientWidth || 1) / (container.clientHeight || 1);
    const camera = new THREE.PerspectiveCamera(46, aspect, 0.1, 160);

    // 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x60a5fa, 0x090e17, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe6c7, 2.0);
    keyLight.position.set(16, 26, 12);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 75;
      keyLight.shadow.camera.left = -22;
      keyLight.shadow.camera.right = 22;
      keyLight.shadow.camera.top = 22;
      keyLight.shadow.camera.bottom = -22;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);
    scene.add(keyLight.target);

    const rimLight = new THREE.DirectionalLight(0xa855f7, 0.9);
    rimLight.position.set(-14, 12, -16);
    scene.add(rimLight);

    // Architectural 3D Floor Grid Reference Plane (snaps with player for infinite coverage)
    const gridHelper = new THREE.GridHelper(160, 64, 0x1e3a5f, 0x111c2d);
    gridHelper.position.y = -0.42;
    scene.add(gridHelper);

    // Shared Geometries & Materials (for clean disposal & instanced efficiency)
    const disposables: { dispose: () => void }[] = [envTex];
    function track<T extends { dispose: () => void }>(item: T): T {
      disposables.push(item);
      return item;
    }

    // Cosmic Starfield & Ambient Shards (follows player horizontally)
    const starPositions = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 90;
      starPositions[i * 3 + 1] = -3 + Math.random() * 24;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const starGeo = track(new THREE.BufferGeometry());
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = track(new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.14, transparent: true, opacity: 0.65 }));
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    const slabGeo = track(new THREE.BoxGeometry(CELL_SIZE * 0.94, 0.42, CELL_SIZE * 0.94));
    const trimGeo = track(new THREE.BoxGeometry(CELL_SIZE * 0.98, 0.08, CELL_SIZE * 0.98));
    const railGeo = track(new THREE.BoxGeometry(0.14, 0.07, CELL_SIZE * 0.92));
    const edgeGlowGeo = track(new THREE.BoxGeometry(0.08, 0.09, CELL_SIZE * 0.95));
    const dirArrowGeo = track(new THREE.ConeGeometry(0.16, 0.34, 3));
    const gemGeo = track(new THREE.OctahedronGeometry(0.3, 0));
    const switchBaseGeo = track(new THREE.CylinderGeometry(0.38, 0.44, 0.14, 16));
    const switchCapGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 16));
    const pylonGeo = track(new THREE.CylinderGeometry(0.08, 0.11, 0.95, 10));
    const beamGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 0.92, 8));
    const pulseWallGeo = track(new THREE.BoxGeometry(1.9, 0.85, 0.24));
    const portalTorusGeo = track(new THREE.TorusGeometry(0.75, 0.09, 12, 28));
    const portalBeamGeo = track(new THREE.CylinderGeometry(0.42, 0.55, 3.2, 18, 1, true));
    const ringMarkerGeo = track(new THREE.TorusGeometry(0.58, 0.05, 8, 24));
    const boostChevronGeo = track(new THREE.ConeGeometry(0.22, 0.4, 4));
    const particleGeo = track(new THREE.BoxGeometry(0.16, 0.16, 0.16));

    const slabMatDefault = track(new THREE.MeshStandardMaterial({ color: 0x162235, roughness: 0.44, metalness: 0.38 }));
    const slabMatTurn = track(new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.3, metalness: 0.5 }));
    const slabMatStart = track(new THREE.MeshStandardMaterial({ color: 0x13334c, roughness: 0.35, metalness: 0.45, emissive: 0x0ea5e9, emissiveIntensity: 0.3 }));
    const slabMatEnd = track(new THREE.MeshStandardMaterial({ color: 0x113d30, roughness: 0.35, metalness: 0.45, emissive: 0x10b981, emissiveIntensity: 0.4 }));
    const slabMatPortal = track(new THREE.MeshStandardMaterial({ color: 0x2a1847, roughness: 0.3, metalness: 0.55, emissive: 0x9333ea, emissiveIntensity: 0.38 }));
    const trimMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.3, metalness: 0.75 }));
    const islandEdgeMats = [
      track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.2 })),
      track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.65, roughness: 0.2 })),
      track(new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.65, roughness: 0.2 })),
      track(new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x9333ea, emissiveIntensity: 0.65, roughness: 0.2 })),
      track(new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.65, roughness: 0.2 })),
    ];
    const railCyanMat = track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.65, roughness: 0.2, metalness: 0.6 }));
    const railAmberMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.6, roughness: 0.2, metalness: 0.6 }));
    const dirArrowMat = track(new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.65, roughness: 0.25 }));
    const gemMat = track(new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.1, metalness: 0.15, clearcoat: 1.0 }));
    const switchGoldMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.55, roughness: 0.25, metalness: 0.8 }));
    const switchDoneMat = track(new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.7, roughness: 0.25, metalness: 0.7 }));
    const pylonMat = track(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.25, metalness: 0.85 }));
    const laserMat = track(new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 1.5, roughness: 0.2 }));
    const pulseWallMat = track(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.75, transparent: true, opacity: 0.86, roughness: 0.2, metalness: 0.5 }));
    const portalInMat = track(new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0xa855f7, emissiveIntensity: 1.1, roughness: 0.2, metalness: 0.7 }));
    const portalOutMat = track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.1, roughness: 0.2, metalness: 0.7 }));
    const portalBeamInMat = track(new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }));
    const portalBeamOutMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }));
    const turnRingMat = track(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.95, roughness: 0.2 }));
    const boostPadMat = track(new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 0.95, roughness: 0.2 }));
    const hintRingMat = track(new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 1.1, transparent: true, opacity: 0.85 }));

    // Build 3D Level Track Group
    const levelGroup = new THREE.Group();
    scene.add(levelGroup);

    const gemMeshes = new Map<string, THREE.Mesh>();
    const laserGroups = new Map<string, { group: THREE.Group; gateId?: number }>();
    const switchCaps = new Map<number, THREE.Mesh>();
    const barrierMeshes = new Map<number, THREE.Mesh>();
    const portalRings: THREE.Mesh[] = [];
    const turnRings: { mesh: THREE.Mesh; nodeIdx: number }[] = [];
    const hintRings: { mesh: THREE.Mesh; nodeIdx: number }[] = [];
    const nodeSlabMeshes: THREE.Mesh[] = [];
    const nodeGroups: { grp: THREE.Group; index: number }[] = [];

    const tmpPos = new THREE.Vector3();
    for (const node of level.nodes) {
      gridToWorld(node.gx, node.gy, tmpPos);
      const nodeGrp = new THREE.Group();
      nodeGrp.position.copy(tmpPos);

      const slabMat =
        node.kind === 'START'
          ? slabMatStart
          : node.kind === 'END'
            ? slabMatEnd
            : node.kind === 'PORTAL_IN' || node.kind === 'PORTAL_OUT'
              ? slabMatPortal
              : node.requiresTurn
                ? slabMatTurn
                : slabMatDefault;

      const slab = new THREE.Mesh(slabGeo, slabMat);
      slab.position.y = -0.21;
      slab.receiveShadow = !isSoftwareGl;
      slab.castShadow = !isSoftwareGl;
      nodeGrp.add(slab);
      nodeSlabMeshes.push(slab);

      const trim = new THREE.Mesh(trimGeo, trimMat);
      trim.position.y = -0.36;
      nodeGrp.add(trim);

      // Vibrant per-island neon outer edge bars + directional guide chevron
      const horizOut = node.headingOut === 'SE' || node.headingOut === 'NW';
      const edgeMat = islandEdgeMats[node.island % islandEdgeMats.length];
      for (const sideSign of [-1, 1] as const) {
        const edgeBar = new THREE.Mesh(edgeGlowGeo, edgeMat);
        if (horizOut) {
          edgeBar.rotation.y = Math.PI / 2;
          edgeBar.position.set(0, 0.01, sideSign * (CELL_SIZE * 0.45));
        } else {
          edgeBar.position.set(sideSign * (CELL_SIZE * 0.45), 0.01, 0);
        }
        nodeGrp.add(edgeBar);
      }

      if (node.index % 2 === 0 && !node.requiresTurn) {
        const hv = HEADING_VEC[node.headingOut];
        const arrow = new THREE.Mesh(dirArrowGeo, dirArrowMat);
        arrow.position.y = 0.03;
        arrow.rotation.x = Math.PI / 2;
        arrow.rotation.z = -Math.atan2(hv.dx, hv.dz);
        nodeGrp.add(arrow);
      }

      // Route Hint Ring (visible when Hint active)
      const hRing = new THREE.Mesh(ringMarkerGeo, hintRingMat);
      hRing.rotation.x = Math.PI / 2;
      hRing.position.y = 0.03;
      hRing.visible = false;
      nodeGrp.add(hRing);
      hintRings.push({ mesh: hRing, nodeIdx: node.index });

      // Dual-lane glowing conduit rails
      if (node.dualLane) {
        for (const laneIdx of [0, 1] as const) {
          const off = getLaneOffset3D(node.headingOut, laneIdx);
          const rail = new THREE.Mesh(railGeo, laneIdx === 0 ? railCyanMat : railAmberMat);
          rail.position.set(off.ox, 0.02, off.oz);
          if (horizOut) rail.rotation.y = Math.PI / 2;
          nodeGrp.add(rail);
        }
      }

      // Turn Beacon Ring
      if (node.requiresTurn) {
        const tRing = new THREE.Mesh(ringMarkerGeo, turnRingMat);
        tRing.rotation.x = Math.PI / 2;
        tRing.position.y = 0.04;
        nodeGrp.add(tRing);
        turnRings.push({ mesh: tRing, nodeIdx: node.index });
      }

      // 3D Portal Arch + Vertical Quantum Beam
      if (node.kind === 'PORTAL_IN' || node.kind === 'PORTAL_OUT') {
        const pRing = new THREE.Mesh(
          portalTorusGeo,
          node.kind === 'PORTAL_IN' ? portalInMat : portalOutMat,
        );
        pRing.position.y = 0.85;
        if (node.headingIn === 'SE' || node.headingIn === 'NW') {
          pRing.rotation.y = Math.PI / 2;
        }
        nodeGrp.add(pRing);
        portalRings.push(pRing);

        const pBeam = new THREE.Mesh(
          portalBeamGeo,
          node.kind === 'PORTAL_IN' ? portalBeamInMat : portalBeamOutMat,
        );
        pBeam.position.y = 1.6;
        nodeGrp.add(pBeam);
      }

      // Lane 3D Interactive Props
      if (node.dualLane) {
        for (const laneIdx of [0, 1] as const) {
          const feat = node.lanes[laneIdx];
          if (feat.type === 'NONE') continue;
          const off = getLaneOffset3D(node.headingOut, laneIdx);

          if (feat.type === 'GEM') {
            const g = new THREE.Mesh(gemGeo, gemMat);
            g.position.set(off.ox, 0.48, off.oz);
            g.castShadow = !isSoftwareGl;
            nodeGrp.add(g);
            gemMeshes.set(`${node.index}-${laneIdx}`, g);
          } else if (feat.type === 'SWITCH') {
            const base = new THREE.Mesh(switchBaseGeo, pylonMat);
            base.position.set(off.ox, 0.06, off.oz);
            nodeGrp.add(base);
            const cap = new THREE.Mesh(switchCapGeo, switchGoldMat);
            cap.position.set(off.ox, 0.16, off.oz);
            nodeGrp.add(cap);
            if (feat.gateId) switchCaps.set(feat.gateId, cap);
          } else if (feat.type === 'BOOST_PAD') {
            const chev = new THREE.Mesh(boostChevronGeo, boostPadMat);
            chev.position.set(off.ox, 0.14, off.oz);
            chev.rotation.x = Math.PI / 2;
            nodeGrp.add(chev);
          } else if (feat.type === 'LASER') {
            const lGrp = new THREE.Group();
            lGrp.position.set(off.ox, 0, off.oz);
            const p1 = new THREE.Mesh(pylonGeo, pylonMat);
            p1.position.set(-0.35, 0.45, 0);
            const p2 = new THREE.Mesh(pylonGeo, pylonMat);
            p2.position.set(0.35, 0.45, 0);
            const beam = new THREE.Mesh(beamGeo, laserMat);
            beam.rotation.z = Math.PI / 2;
            beam.position.set(0, 0.55, 0);
            lGrp.add(p1, p2, beam);
            nodeGrp.add(lGrp);
            laserGroups.set(`${node.index}-${laneIdx}`, { group: lGrp, gateId: feat.gateId });
          } else if (feat.type === 'PULSE_BARRIER' && laneIdx === 0) {
            const wall = new THREE.Mesh(pulseWallGeo, pulseWallMat);
            wall.position.set(0, 0.44, 0);
            if (node.headingOut === 'SE' || node.headingOut === 'NW') {
              wall.rotation.y = Math.PI / 2;
            }
            nodeGrp.add(wall);
            barrierMeshes.set(node.index, wall);
          }
        }
      }

      nodeGroups.push({ grp: nodeGrp, index: node.index });
      levelGroup.add(nodeGrp);
    }

    // Composite 4-Part Hero Player Energy Core (THREE.Group)
    const playerGroup = new THREE.Group();
    const playerCoreMat = track(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.5,
      roughness: 0.15,
      metalness: 0.2,
    }));
    const playerCore = new THREE.Mesh(track(new THREE.SphereGeometry(0.34, 24, 24)), playerCoreMat);
    playerCore.position.y = 0.46;
    playerCore.castShadow = !isSoftwareGl;

    const gimbalMat = track(new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.18,
      metalness: 0.9,
    }));
    const gimbalOuter = new THREE.Mesh(track(new THREE.TorusGeometry(0.48, 0.045, 10, 28)), gimbalMat);
    gimbalOuter.position.y = 0.46;

    const gyroInnerMat = track(new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.6,
      roughness: 0.25,
      metalness: 0.8,
    }));
    const gyroInner = new THREE.Mesh(track(new THREE.TorusGeometry(0.4, 0.03, 8, 24)), gyroInnerMat);
    gyroInner.position.y = 0.46;
    gyroInner.rotation.x = Math.PI / 2;

    const shadowDisc = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.45, 20)),
      track(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.02;

    const playerLight = new THREE.PointLight(0x38bdf8, 3.2, 8);
    playerLight.position.set(0, 1.1, 0);

    playerGroup.add(playerCore, gimbalOuter, gyroInner, shadowDisc, playerLight);
    scene.add(playerGroup);

    // 10-Node Tapered Energy Comet Trail behind Player Core
    const trailMat = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 }));
    const trailGeo = track(new THREE.SphereGeometry(0.18, 10, 10));
    const trailMeshes: THREE.Mesh[] = Array.from({ length: 10 }, (_, idx) => {
      const m = new THREE.Mesh(trailGeo, trailMat);
      m.position.y = 0.44;
      m.scale.setScalar(Math.max(0.2, 1 - idx * 0.08));
      scene.add(m);
      return m;
    });
    const trailHistory: { x: number; z: number }[] = [];

    // Multiplayer Rival 3D Groups (up to 5 rivals)
    const rivalColors = [0xf43f5e, 0xa855f7, 0xf59e0b, 0x10b981, 0xec4899];
    const rivalGroups: THREE.Group[] = rivalColors.map((col) => {
      const grp = new THREE.Group();
      const mat = track(new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: col,
        emissiveIntensity: 1.3,
        roughness: 0.2,
      }));
      const sphere = new THREE.Mesh(track(new THREE.SphereGeometry(0.28, 16, 16)), mat);
      sphere.position.y = 0.45;
      const ring = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.4, 0.035, 8, 20)),
        track(new THREE.MeshStandardMaterial({ color: col, metalness: 0.7, roughness: 0.25 })),
      );
      ring.position.y = 0.45;
      ring.rotation.x = Math.PI / 2;
      grp.add(sphere, ring);
      grp.visible = false;
      scene.add(grp);
      return grp;
    });

    // 3D Particle Pool
    const particles: Particle3D[] = [];
    const particleColors = new Map<number, THREE.MeshBasicMaterial>();
    const spawnBurst3D = (x: number, y: number, z: number, colorHex: number, count = 14) => {
      let mat = particleColors.get(colorHex);
      if (!mat) {
        mat = track(new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 }));
        particleColors.set(colorHex, mat);
      }
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(particleGeo, mat);
        m.position.set(x, y, z);
        scene.add(m);
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const spd = 2.2 + Math.random() * 3.2;
        particles.push({
          mesh: m,
          vx: Math.cos(ang) * spd,
          vy: 2.5 + Math.random() * 3.0,
          vz: Math.sin(ang) * spd,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.25,
        });
      }
    };

    // Initialize camera at Start Node
    const startNode = level.nodes[0];
    if (startNode) {
      gridToWorld(startNode.gx, startNode.gy, _orbPos);
      playerGroup.position.copy(_orbPos);
      camera.position.set(_orbPos.x + 9.5, 12.8, _orbPos.z + 9.5);
      camera.lookAt(_orbPos.x, 0, _orbPos.z);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const rewindToCheckpoint = (reason: string) => {
      const s = simRef.current;
      soundEngine.playHit();
      s.mistakes += 1;
      s.combo = 0;
      s.hitstopTimer = 0.055;
      s.shakeTimer = 0.28;
      s.shakeIntensity = 0.4;
      s.boostTimer = 0;

      const curNode = level.nodes[s.nodeIdx];
      if (curNode) {
        gridToWorld(curNode.gx, curNode.gy, _orbPos);
        spawnBurst3D(_orbPos.x, 0.5, _orbPos.z, 0xf43f5e, 18);
      }

      if (!isMultiplayer) {
        s.shields -= 1;
        if (s.shields <= 0) {
          s.failed = true;
          const pct = Math.round((s.nodeIdx / Math.max(1, level.nodeCount - 1)) * 1000) / 10;
          callbacksRef.current.onGameOver({
            progressPct: pct,
            timeMs: Math.round(s.elapsedMs),
            moves: s.moves,
            score: Math.round(s.score),
          });
          return;
        }
      }

      s.nodeIdx = s.checkpointNodeIdx;
      s.segmentT = 0;
      s.turnedThisNode = false;
      s.turnBufferTimer = 0;
      s.respawnFreezeTimer = 0.55;
      s.bannerText = reason;
      s.bannerTimer = 1.4;
    };

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) return;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const stepSimulation = (dt: number) => {
      const s = simRef.current;
      if (pausedRef.current || s.finished || s.failed) return;

      if (s.hitstopTimer > 0) {
        s.hitstopTimer = Math.max(0, s.hitstopTimer - dt);
        return;
      }

      s.elapsedMs += dt * 1000;
      if (s.bannerTimer > 0) {
        s.bannerTimer -= dt;
        if (s.bannerTimer <= 0) s.bannerText = null;
      }
      if (s.hintTimer > 0) s.hintTimer = Math.max(0, s.hintTimer - dt);
      if (s.shakeTimer > 0) s.shakeTimer = Math.max(0, s.shakeTimer - dt);
      if (s.turnBufferTimer > 0) s.turnBufferTimer = Math.max(0, s.turnBufferTimer - dt);
      if (s.boostTimer > 0) s.boostTimer = Math.max(0, s.boostTimer - dt);

      s.visualLane += (s.lane - s.visualLane) * (1 - Math.exp(-22 * dt));

      if (s.respawnFreezeTimer > 0) {
        s.respawnFreezeTimer = Math.max(0, s.respawnFreezeTimer - dt);
        return;
      }

      const curNode = level.nodes[s.nodeIdx];
      const nextNode = level.nodes[s.nodeIdx + 1];
      if (!curNode || !nextNode) {
        s.finished = true;
        soundEngine.playVictory();
        const timeBonus = Math.max(0, Math.round(level.nodeCount * 22 - s.elapsedMs / 35));
        const finalScore = Math.round(
          (s.score + level.levelNumber * 12 + s.shields * 150 + timeBonus) *
            (proModeRef.current ? 1.5 : 1),
        );
        s.score = finalScore;
        callbacksRef.current.onProgressSync?.(100, true, Math.round(s.elapsedMs), s.mistakes);
        callbacksRef.current.onLevelComplete({
          timeMs: Math.round(s.elapsedMs),
          moves: s.moves,
          score: finalScore,
          gemsCollected: s.gemsCollected,
          mistakes: s.mistakes,
        });
        return;
      }

      const boostMult = s.boostTimer > 0 ? 1.58 : 1;
      const proMult = proModeRef.current ? 1.22 : 1;
      const speed = level.speedBase * boostMult * proMult;

      if (curNode.requiresTurn && !s.turnedThisNode && s.turnBufferTimer > 0) {
        const directionOk =
          !proModeRef.current || !s.turnBufferSide || s.turnBufferSide === curNode.turnSide;
        if (directionOk) {
          s.turnedThisNode = true;
          s.turnBufferTimer = 0;
          s.combo += 1;
          s.boostCharge = Math.min(100, s.boostCharge + 8);
          s.score += (25 + s.combo * 5) * (s.boostTimer > 0 ? 2 : 1);
          soundEngine.playTurn(s.combo);
          gridToWorld(curNode.gx, curNode.gy, _orbPos);
          spawnBurst3D(_orbPos.x, 0.4, _orbPos.z, 0x38bdf8, 8);
        }
      }

      if (nextNode.requiresTurn && s.segmentT >= 0.62 && s.turnBufferTimer > 0) {
        s.turnBufferTimer = Math.max(s.turnBufferTimer, 0.16);
      }

      s.segmentT += speed * dt;

      if (s.segmentT >= 1) {
        if (curNode.requiresTurn && !s.turnedThisNode) {
          rewindToCheckpoint('MISSED TURN');
          return;
        }

        s.nodeIdx += 1;
        s.segmentT -= 1;
        s.turnedThisNode = false;

        const arrived = level.nodes[s.nodeIdx];
        if (!arrived) return;

        if (arrived.isCheckpoint && s.nodeIdx > s.checkpointNodeIdx) {
          s.checkpointNodeIdx = s.nodeIdx;
          s.bannerText = 'CHECKPOINT LOCKED';
          s.bannerTimer = 0.9;
        }

        if (arrived.kind === 'PORTAL_IN' && arrived.portalTargetIndex !== undefined) {
          gridToWorld(arrived.gx, arrived.gy, _orbPos);
          spawnBurst3D(_orbPos.x, 0.6, _orbPos.z, 0xa855f7, 16);
          const dest = level.nodes[arrived.portalTargetIndex];
          gridToWorld(dest.gx, dest.gy, _orbPos);
          spawnBurst3D(_orbPos.x, 0.6, _orbPos.z, 0x38bdf8, 16);
          soundEngine.playPortalWarp();
          s.nodeIdx = arrived.portalTargetIndex;
          s.segmentT = 0;
          s.bannerText = 'QUANTUM WARP';
          s.bannerTimer = 1.0;
          return;
        }

        const activeLaneIdx: 0 | 1 = arrived.dualLane ? s.lane : 0;
        const feat = arrived.dualLane ? arrived.lanes[activeLaneIdx] : { type: 'NONE' as const };
        gridToWorld(arrived.gx, arrived.gy, _orbPos);

        if (feat.type === 'GEM') {
          const key = `${arrived.index}-${activeLaneIdx}`;
          if (!s.collectedGems.has(key)) {
            s.collectedGems.add(key);
            s.gemsCollected += 1;
            s.boostCharge = Math.min(100, s.boostCharge + 35);
            s.score += 60 * (s.boostTimer > 0 ? 2 : 1);
            soundEngine.playGem();
            const gMesh = gemMeshes.get(key);
            if (gMesh) gMesh.visible = false;
            spawnBurst3D(_orbPos.x, 0.5, _orbPos.z, 0x38bdf8, 10);
          }
        } else if (feat.type === 'SWITCH' && feat.gateId) {
          if (!s.unlockedGates.has(feat.gateId)) {
            s.unlockedGates.add(feat.gateId);
            s.score += 90;
            soundEngine.playSwitchUnlock();
            const cap = switchCaps.get(feat.gateId);
            if (cap) cap.material = switchDoneMat;
            for (const item of laserGroups.values()) {
              if (item.gateId === feat.gateId) item.group.visible = false;
            }
            spawnBurst3D(_orbPos.x, 0.4, _orbPos.z, 0xf59e0b, 14);
            s.bannerText = `GATE #${feat.gateId} UNLOCKED`;
            s.bannerTimer = 1.1;
          }
        } else if (feat.type === 'BOOST_PAD') {
          s.boostCharge = 100;
          s.boostTimer = Math.max(s.boostTimer, 1.5);
          soundEngine.playBoost();
          spawnBurst3D(_orbPos.x, 0.4, _orbPos.z, 0x10b981, 12);
        } else if (feat.type === 'LASER') {
          const isUnlocked = feat.gateId ? s.unlockedGates.has(feat.gateId) : false;
          if (!isUnlocked) {
            rewindToCheckpoint(feat.gateId ? `HIT SWITCH #${feat.gateId} FIRST` : 'LASER BARRIER');
            return;
          }
        } else if (feat.type === 'PULSE_BARRIER') {
          if (s.boostTimer > 0) {
            if (!s.shatteredBarriers.has(arrived.index)) {
              s.shatteredBarriers.add(arrived.index);
              s.score += 150;
              s.shakeTimer = 0.18;
              s.shakeIntensity = 0.28;
              const bMesh = barrierMeshes.get(arrived.index);
              if (bMesh) bMesh.visible = false;
              spawnBurst3D(_orbPos.x, 0.5, _orbPos.z, 0xf59e0b, 20);
            }
          } else {
            rewindToCheckpoint('ACTIVATE BOOST TO SHATTER');
            return;
          }
        }
      }
    };

    const tick = () => {
      if (disposed) return;
      const rawDt = clock.getDelta();
      const elapsed = clock.elapsedTime;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      stepSimulation(dt);

      const s = simRef.current;

      // Sync reset visibility if restarted
      if (s.collectedGems.size === 0) {
        gemMeshes.forEach((m) => {
          m.visible = true;
        });
      }
      if (s.unlockedGates.size === 0) {
        switchCaps.forEach((c) => {
          c.material = switchGoldMat;
        });
        laserGroups.forEach((item) => {
          item.group.visible = true;
        });
      }
      if (s.shatteredBarriers.size === 0) {
        barrierMeshes.forEach((b) => {
          b.visible = true;
        });
      }

      // Compute 3D Player Core World Position
      const curNode = level.nodes[s.nodeIdx] ?? level.nodes[0];
      const nextNode = level.nodes[Math.min(level.nodes.length - 1, s.nodeIdx + 1)] ?? curNode;
      const xA = curNode.gx * CELL_SIZE;
      const zA = curNode.gy * CELL_SIZE;
      const xB = curNode.kind === 'PORTAL_IN' ? xA : nextNode.gx * CELL_SIZE;
      const zB = curNode.kind === 'PORTAL_IN' ? zA : nextNode.gy * CELL_SIZE;

      const offA = curNode.dualLane ? getLaneOffset3D(curNode.headingOut, s.visualLane) : { ox: 0, oz: 0 };
      const offB = nextNode.dualLane ? getLaneOffset3D(nextNode.headingOut, s.visualLane) : { ox: 0, oz: 0 };

      const px = xA + (xB - xA) * s.segmentT + offA.ox + (offB.ox - offA.ox) * s.segmentT;
      const pz = zA + (zB - zA) * s.segmentT + offA.oz + (offB.oz - offA.oz) * s.segmentT;

      playerGroup.position.set(px, 0, pz);
      gimbalOuter.rotation.y += dt * (s.boostTimer > 0 ? 7.5 : 2.8);
      gimbalOuter.rotation.x = Math.sin(elapsed * 2.2) * 0.35;
      gyroInner.rotation.z += dt * 4.2;

      const isBoost = s.boostTimer > 0;
      playerCoreMat.emissive.setHex(isBoost ? 0xf59e0b : 0x38bdf8);
      playerLight.color.setHex(isBoost ? 0xf59e0b : 0x38bdf8);
      trailMat.color.setHex(isBoost ? 0xf59e0b : 0x38bdf8);

      // Update tapered comet energy trail (clear cleanly on portal warp or reset)
      if (
        trailHistory.length > 0 &&
        Math.hypot(trailHistory[0].x - px, trailHistory[0].z - pz) > 4
      ) {
        trailHistory.length = 0;
      }
      trailHistory.unshift({ x: px, z: pz });
      if (trailHistory.length > 22) trailHistory.pop();
      for (let t = 0; t < trailMeshes.length; t++) {
        const sample = trailHistory[Math.min(trailHistory.length - 1, (t + 1) * 2)] ?? { x: px, z: pz };
        trailMeshes[t].position.set(sample.x, 0.44, sample.z);
      }

      // Cull distant track nodes outside active window for locked 60 FPS on 420-node tracks
      for (let i = 0; i < nodeGroups.length; i++) {
        const ng = nodeGroups[i];
        ng.grp.visible = Math.abs(ng.index - s.nodeIdx) <= 36;
      }

      // Animate Gems, Portals, Turn Rings, Hint Rings
      gemMeshes.forEach((m, key) => {
        if (!m.visible) return;
        m.rotation.y += dt * 2.4;
        m.position.y = 0.48 + Math.sin(elapsed * 3.5 + key.length) * 0.08;
      });
      portalRings.forEach((p) => {
        p.rotation.z += dt * 2.2;
      });
      turnRings.forEach(({ mesh, nodeIdx }) => {
        const isCurrent = nodeIdx === s.nodeIdx;
        const scale = isCurrent ? Math.max(0.45, 1.35 * (1 - s.segmentT)) : 0.9 + Math.sin(elapsed * 5) * 0.1;
        mesh.scale.set(scale, scale, 1);
      });
      hintRings.forEach(({ mesh, nodeIdx }) => {
        mesh.visible = s.hintTimer > 0 && nodeIdx >= s.nodeIdx && nodeIdx <= s.nodeIdx + 8;
      });

      // Update Multiplayer Rival 3D Spheres
      const totalNodes = Math.max(1, level.nodes.length - 1);
      rivalGroups.forEach((rGrp, idx) => {
        const rival = isMultiplayer ? rivalsRef.current[idx] : undefined;
        if (!rival) {
          rGrp.visible = false;
          return;
        }
        rGrp.visible = true;
        const rFloat = (rival.progressPct / 100) * totalNodes;
        const rIdx = Math.min(totalNodes, Math.floor(rFloat));
        const rNext = Math.min(totalNodes, rIdx + 1);
        const rT = rFloat - rIdx;
        const nA = level.nodes[rIdx];
        const nB = level.nodes[rNext];
        const rx = (nA.gx + (nB.gx - nA.gx) * rT) * CELL_SIZE;
        const rz = (nA.gy + (nB.gy - nA.gy) * rT) * CELL_SIZE;
        rGrp.position.set(rx, 0, rz);
      });

      // Update 3D Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          scene.remove(pt.mesh);
          particles.splice(i, 1);
        } else {
          pt.mesh.position.x += pt.vx * dt;
          pt.mesh.position.y += pt.vy * dt;
          pt.mesh.position.z += pt.vz * dt;
          pt.vy -= 9.5 * dt;
          const sc = Math.max(0.01, 1 - pt.life / pt.maxLife);
          pt.mesh.scale.setScalar(sc);
        }
      }

      // Smooth Isometric 3D Chase Camera + Portrait Aspect Adaptation + Forward Turn Lead + FOV boost kick + Shake
      const aspectRatio = camera.aspect || 1;
      const portraitPull = aspectRatio < 1 ? 1 + (1 - aspectRatio) * 0.72 : 1;
      const baseFov = aspectRatio < 0.85 ? 54 : 48;
      const targetFov = isBoost ? baseFov + 6 : baseFov;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
        camera.updateProjectionMatrix();
      }

      let shakeX = 0;
      let shakeZ = 0;
      if (s.shakeTimer > 0) {
        shakeX = (Math.random() - 0.5) * s.shakeIntensity;
        shakeZ = (Math.random() - 0.5) * s.shakeIntensity;
      }

      const leadVec = HEADING_VEC[curNode.headingOut];
      const lookAheadX = leadVec.dx * 1.1;
      const lookAheadZ = leadVec.dz * 1.1;

      _camTarget.set(
        px + lookAheadX + 10.2 * portraitPull + shakeX,
        13.6 * portraitPull,
        pz + lookAheadZ + 10.2 * portraitPull + shakeZ,
      );
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTarget.x, 7.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTarget.y, 7.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTarget.z, 7.5, dt);

      _lookTarget.set(px + lookAheadX, 0.2, pz + lookAheadZ);
      camera.lookAt(_lookTarget);

      keyLight.position.set(px + 14, 24, pz + 10);
      keyLight.target.position.copy(playerGroup.position);
      keyLight.target.updateMatrixWorld();

      gridHelper.position.x = Math.round(px / 2.5) * 2.5;
      gridHelper.position.z = Math.round(pz / 2.5) * 2.5;
      starField.position.set(px, 0, pz);

      renderer.render(scene, camera);

      // Push React HUD at ~15fps
      const nowPerf = performance.now();
      const pct = Math.min(
        100,
        Math.round(((s.nodeIdx + s.segmentT) / Math.max(1, level.nodeCount - 1)) * 1000) / 10,
      );
      if (nowPerf - s.lastHudPush > 65) {
        s.lastHudPush = nowPerf;
        callbacksRef.current.onHudUpdate({
          progressPct: pct,
          elapsedMs: s.elapsedMs,
          score: Math.round(s.score),
          moves: s.moves,
          shields: s.shields,
          maxShields: s.maxShields,
          boostCharge: Math.round(s.boostCharge),
          isBoosting: s.boostTimer > 0,
          gemsCollected: s.gemsCollected,
          combo: s.combo,
          currentLane: s.lane,
          hintActive: s.hintTimer > 0,
          bannerText: s.bannerText,
        });
      }

      if (isMultiplayer && !s.finished && nowPerf - s.lastNetSync > 140) {
        s.lastNetSync = nowPerf;
        callbacksRef.current.onProgressSync?.(pct, false, Math.round(s.elapsedMs), s.mistakes);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      frameId = window.setTimeout(tick, 16);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      particles.forEach((p) => scene.remove(p.mesh));
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, [level, isMultiplayer]);

  const swipeStartYRef = useRef<number | null>(null);

  return (
    <div
      className="relative w-full h-full bg-[#090E17]"
      onPointerDown={(e) => {
        swipeStartYRef.current = e.clientY;
        const rect = e.currentTarget.getBoundingClientRect();
        const relX = e.clientX - rect.left;
        if (proModeRef.current) {
          handleTurnAction(relX < rect.width * 0.5 ? 'LEFT' : 'RIGHT');
        } else {
          handleTurnAction();
        }
      }}
      onPointerUp={(e) => {
        if (swipeStartYRef.current !== null) {
          const dy = e.clientY - swipeStartYRef.current;
          if (Math.abs(dy) > 36) {
            handleLaneSwitchAction();
          }
          swipeStartYRef.current = null;
        }
      }}
    >
      <div ref={mountRef} className="w-full h-full" />
      {webglLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B1018]/90 text-sm text-slate-300">
          Restoring 3D WebGL context...
        </div>
      )}
    </div>
  );
});
