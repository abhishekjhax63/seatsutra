import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CameraMode,
  ComparisonView,
  DiffEntry,
  SeatingState,
  Table,
  ZoneType,
} from '../types/seating';
import { createVenueProps, HALL_BOUNDS } from '../data/demoDataset';
import { detectSoftwareGl, isWebGLAvailable, scheduleAfterDraw } from '../utils/webgl';

export interface HoveredTableInfo {
  table: Table;
  x: number;
  y: number;
}

interface VenueScene3DProps {
  state: SeatingState;
  beforeState: SeatingState | null;
  comparisonView: ComparisonView;
  diffEntries: DiffEntry[];
  cameraMode: Exclude<CameraMode, '2d'>;
  resetCounter: number;
  selectedTableId: string | null;
  zoneVisibility: Record<ZoneType, boolean>;
  isSolving: boolean;
  onSelectTable: (tableId: string) => void;
  onHoverTable: (info: HoveredTableInfo | null) => void;
  onWebGLUnavailable: () => void;
}

const ZONE_COLORS: Record<ZoneType, number> = {
  warm: 0xf59e0b,
  accessible: 0x38bdf8,
  standard: 0xa6ff36,
  cold: 0x64748b,
};

function createFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#151714';
  ctx.fillRect(0, 0, size, size);

  // Subtle architectural tile grid
  ctx.strokeStyle = 'rgba(245, 247, 242, 0.045)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Fine stone grain specks
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillStyle =
      Math.random() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 6);
  return tex;
}

function createTableLabelTexture(label: string, isReserve: boolean): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isReserve ? '#1b260e' : '#181a17';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isReserve ? '#A6FF36' : 'rgba(245,247,242,0.5)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = isReserve ? '#A6FF36' : '#F5F7F2';
  ctx.font = 'bold 40px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRadialGlowTexture(colorRgba: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, colorRgba);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export function VenueScene3D({
  state,
  beforeState,
  comparisonView,
  diffEntries,
  cameraMode,
  resetCounter,
  selectedTableId,
  zoneVisibility,
  isSolving,
  onSelectTable,
  onHoverTable,
  onWebGLUnavailable,
}: VenueScene3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [contextLost, setContextLost] = useState(false);

  // Store latest React props in refs so WebGL mounts once
  const propsRef = useRef({
    state,
    beforeState,
    comparisonView,
    diffEntries,
    cameraMode,
    selectedTableId,
    zoneVisibility,
    isSolving,
    onSelectTable,
    onHoverTable,
    onWebGLUnavailable,
  });
  propsRef.current = {
    state,
    beforeState,
    comparisonView,
    diffEntries,
    cameraMode,
    selectedTableId,
    zoneVisibility,
    isSolving,
    onSelectTable,
    onHoverTable,
    onWebGLUnavailable,
  };

  // Trigger handles exposed from the WebGL setup effect
  const syncSceneRef = useRef<(() => void) | null>(null);
  const setCameraTargetRef = useRef<((pos: THREE.Vector3, look: THREE.Vector3) => void) | null>(null);

  // Mount Three.js scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    if (!isWebGLAvailable()) {
      propsRef.current.onWebGLUnavailable();
      return;
    }

    const isSoftwareGl = detectSoftwareGl();
    let disposed = false;
    let frameId = 0;
    const timers: number[] = [];
    const regTimer = (id: number) => timers.push(id);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      propsRef.current.onWebGLUnavailable();
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090909);
    scene.fog = new THREE.Fog(0x090909, 55, 115);

    // Procedural Studio Environment reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 220);
    camera.position.set(0, 38, 43);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.0, 0.6);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 7;
    controls.maxDistance = 72;
    controls.maxPolarAngle = Math.PI / 2.12;
    controls.screenSpacePanning = true;
    controls.update();

    // Smooth camera preset transition state
    const desiredCamPos = new THREE.Vector3().copy(camera.position);
    const desiredLookAt = new THREE.Vector3().copy(controls.target);
    let camTransitionActive = false;

    // 3-point warm/cool architectural lighting rig
    const hemi = new THREE.HemisphereLight(0xd6ebff, 0x1e211c, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.25);
    keyLight.position.set(22, 38, 24);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -32;
      keyLight.shadow.camera.right = 32;
      keyLight.shadow.camera.top = 28;
      keyLight.shadow.camera.bottom = -28;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9be5ff, 0.85);
    rimLight.position.set(-28, 16, -24);
    scene.add(rimLight);

    const stageAccentLight = new THREE.PointLight(0xffd27d, 18, 28, 1.6);
    stageAccentLight.position.set(0, 7, -14.5);
    scene.add(stageAccentLight);

    // Banquet Floor
    const floorTex = createFloorTexture();
    floorTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(HALL_BOUNDS.width + 12, HALL_BOUNDS.depth + 12),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: floorTex,
        roughness: 0.72,
        metalness: 0.14,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Subtle hall perimeter curb & walls (low architectural cutaway walls so camera never clips!)
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e1b,
      roughness: 0.75,
      metalness: 0.25,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(HALL_BOUNDS.width, 3.2, 0.5), wallMat);
    backWall.position.set(0, 1.6, -HALL_BOUNDS.depth / 2);
    scene.add(backWall);

    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xa6ff36,
      emissive: 0x5da007,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.6,
    });
    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(HALL_BOUNDS.width, 0.08, 0.56), trimMat);
    backTrim.position.set(0, 3.22, -HALL_BOUNDS.depth / 2);
    scene.add(backTrim);

    // Accessible Center Boulevard path (blue-lit, wide clearance)
    const aislePath = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, HALL_BOUNDS.depth - 5.8),
      new THREE.MeshStandardMaterial({
        color: 0x112536,
        emissive: 0x0b3a5c,
        emissiveIntensity: 0.35,
        roughness: 0.65,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    aislePath.rotation.x = -Math.PI / 2;
    aislePath.position.set(0, 0.03, 1.5);
    scene.add(aislePath);

    const aisleBorderGeo = new THREE.PlaneGeometry(0.14, HALL_BOUNDS.depth - 5.8);
    const aisleBorderMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.7 });
    const leftBorder = new THREE.Mesh(aisleBorderGeo, aisleBorderMat);
    leftBorder.rotation.x = -Math.PI / 2;
    leftBorder.position.set(-2.55, 0.045, 1.5);
    scene.add(leftBorder);
    const rightBorder = new THREE.Mesh(aisleBorderGeo, aisleBorderMat);
    rightBorder.rotation.x = -Math.PI / 2;
    rightBorder.position.set(2.55, 0.045, 1.5);
    scene.add(rightBorder);

    // Props (Stage, Doors, Radiant Heaters, Potted Plants)
    const props = createVenueProps();
    const warmGlowTex = createRadialGlowTexture('rgba(245, 158, 11, 0.42)');
    const coldGlowTex = createRadialGlowTexture('rgba(100, 116, 139, 0.45)');
    const limeGlowTex = createRadialGlowTexture('rgba(166, 255, 54, 0.42)');

    const heaterGlowMeshes: THREE.Mesh[] = [];
    const coldGlowMeshes: THREE.Mesh[] = [];

    for (const prop of props) {
      if (prop.kind === 'stage') {
        const stageGroup = new THREE.Group();
        stageGroup.position.set(prop.x, 0, prop.z);

        const deck = new THREE.Mesh(
          new THREE.BoxGeometry(17.5, 0.75, 4.4),
          new THREE.MeshStandardMaterial({ color: 0x222520, roughness: 0.55, metalness: 0.25 }),
        );
        deck.position.y = 0.375;
        deck.receiveShadow = true;
        stageGroup.add(deck);

        const stageCarpet = new THREE.Mesh(
          new THREE.BoxGeometry(16.8, 0.08, 3.8),
          new THREE.MeshStandardMaterial({ color: 0x2d241c, roughness: 0.85 }),
        );
        stageCarpet.position.y = 0.78;
        stageGroup.add(stageCarpet);

        const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a94e, metalness: 0.88, roughness: 0.22 });
        const pillarGeo = new THREE.CylinderGeometry(0.18, 0.22, 4.2, 12);
        for (const [px, pz] of [
          [-5.2, -1.2], [5.2, -1.2], [-5.2, 1.2], [5.2, 1.2],
        ]) {
          const p = new THREE.Mesh(pillarGeo, brassMat);
          p.position.set(px, 2.85, pz);
          stageGroup.add(p);
        }

        const canopy = new THREE.Mesh(
          new THREE.BoxGeometry(11.4, 0.32, 3.1),
          new THREE.MeshStandardMaterial({ color: 0xf5f7f2, emissive: 0x4b3b18, emissiveIntensity: 0.22, roughness: 0.4 }),
        );
        canopy.position.set(0, 5.0, 0);
        stageGroup.add(canopy);

        const mandapBackdrop = new THREE.Mesh(
          new THREE.BoxGeometry(7.2, 2.8, 0.22),
          new THREE.MeshStandardMaterial({ color: 0x1c1e1b, roughness: 0.65 }),
        );
        mandapBackdrop.position.set(0, 2.2, -1.5);
        stageGroup.add(mandapBackdrop);

        const sofa = new THREE.Mesh(
          new THREE.BoxGeometry(3.4, 0.8, 1.1),
          new THREE.MeshStandardMaterial({ color: 0xf5f7f2, roughness: 0.68 }),
        );
        sofa.position.set(0, 1.22, 0.2);
        stageGroup.add(sofa);

        scene.add(stageGroup);
      } else if (prop.kind === 'heater') {
        const hg = new THREE.Group();
        hg.position.set(prop.x, 0, prop.z);

        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.52, 0.22, 14),
          new THREE.MeshStandardMaterial({ color: 0x262825, metalness: 0.78, roughness: 0.3 }),
        );
        base.position.y = 0.11;
        hg.add(base);

        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.1, 2.6, 10),
          new THREE.MeshStandardMaterial({ color: 0x3b3e38, metalness: 0.85, roughness: 0.24 }),
        );
        pole.position.y = 1.4;
        hg.add(pole);

        const burner = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.2, 0.6, 14),
          new THREE.MeshStandardMaterial({
            color: 0xffb347,
            emissive: 0xf59e0b,
            emissiveIntensity: 1.6,
            roughness: 0.2,
          }),
        );
        burner.position.y = 2.75;
        hg.add(burner);

        const hood = new THREE.Mesh(
          new THREE.ConeGeometry(0.72, 0.26, 16),
          new THREE.MeshStandardMaterial({ color: 0x2e312d, metalness: 0.88, roughness: 0.24 }),
        );
        hood.position.y = 3.18;
        hg.add(hood);

        const glowDisc = new THREE.Mesh(
          new THREE.PlaneGeometry(5.6, 5.6),
          new THREE.MeshBasicMaterial({ map: warmGlowTex, transparent: true, depthWrite: false }),
        );
        glowDisc.rotation.x = -Math.PI / 2;
        glowDisc.position.y = 0.05;
        hg.add(glowDisc);
        heaterGlowMeshes.push(glowDisc);

        scene.add(hg);
      } else if (prop.kind === 'door') {
        const dg = new THREE.Group();
        dg.position.set(prop.x, 0, prop.z);
        if (prop.rotation) dg.rotation.y = prop.rotation;

        const isMain = prop.id === 'door-main';
        const frame = new THREE.Mesh(
          new THREE.BoxGeometry(isMain ? 6.0 : 4.2, 2.8, 0.4),
          new THREE.MeshStandardMaterial({
            color: isMain ? 0x1d2614 : 0x1a2229,
            metalness: 0.45,
            roughness: 0.45,
          }),
        );
        frame.position.y = 1.4;
        dg.add(frame);

        const doorStrip = new THREE.Mesh(
          new THREE.BoxGeometry(isMain ? 5.6 : 3.8, 0.14, 0.46),
          new THREE.MeshBasicMaterial({ color: isMain ? 0xa6ff36 : 0x64748b }),
        );
        doorStrip.position.y = 2.85;
        dg.add(doorStrip);

        if (!isMain) {
          const coldDisc = new THREE.Mesh(
            new THREE.PlaneGeometry(9.5, 9.5),
            new THREE.MeshBasicMaterial({ map: coldGlowTex, transparent: true, depthWrite: false }),
          );
          coldDisc.rotation.x = -Math.PI / 2;
          coldDisc.position.set(0, 0.05, 3.2);
          dg.add(coldDisc);
          coldGlowMeshes.push(coldDisc);
        } else {
          const entryGlow = new THREE.Mesh(
            new THREE.PlaneGeometry(6.8, 3.8),
            new THREE.MeshBasicMaterial({ map: limeGlowTex, transparent: true, depthWrite: false }),
          );
          entryGlow.rotation.x = -Math.PI / 2;
          entryGlow.position.set(0, 0.05, -1.8);
          dg.add(entryGlow);
        }
        scene.add(dg);
      } else if (prop.kind === 'plant') {
        const pg = new THREE.Group();
        pg.position.set(prop.x, 0, prop.z);
        const pot = new THREE.Mesh(
          new THREE.CylinderGeometry(0.6, 0.42, 0.85, 10),
          new THREE.MeshStandardMaterial({ color: 0x2a2c28, roughness: 0.78 }),
        );
        pot.position.y = 0.425;
        pg.add(pot);

        const foliageMat = new THREE.MeshStandardMaterial({ color: 0x2f6b32, roughness: 0.82 });
        const leaf1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), foliageMat);
        leaf1.position.y = 1.45;
        pg.add(leaf1);
        const leaf2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), foliageMat);
        leaf2.position.set(0.32, 1.95, -0.15);
        pg.add(leaf2);
        scene.add(pg);
      }
    }

    // Build table visual handles (42 tables) for clean raycasting & zone coloring
    interface TableVisual {
      id: string;
      group: THREE.Group;
      hitMesh: THREE.Mesh;
      clothMesh: THREE.Mesh;
      selectRing: THREE.Mesh;
      zoneRings: { zone: ZoneType; mesh: THREE.Mesh }[];
      labelMesh: THREE.Mesh;
      ghostRing: THREE.Mesh;
    }

    const tableVisuals = new Map<string, TableVisual>();
    const interactables: THREE.Object3D[] = [];

    const clothGeo = new THREE.CylinderGeometry(1.18, 1.24, 0.76, 26);
    const hitGeo = new THREE.CylinderGeometry(1.95, 1.95, 1.6, 16);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const centerpieceGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.08, 22);
    const baseSelectGeo = new THREE.RingGeometry(1.92, 2.12, 36);
    const ghostGeo = new THREE.TorusGeometry(1.25, 0.05, 8, 36);

    for (const t of propsRef.current.state.tables) {
      const group = new THREE.Group();
      group.position.set(t.position.x, 0, t.position.z);

      const clothMat = new THREE.MeshStandardMaterial({
        color: t.isReserve ? 0xd9f5b3 : 0xe9ece5,
        roughness: 0.78,
        metalness: 0.06,
        transparent: true,
        opacity: t.isActive ? 1.0 : 0.08,
      });
      const clothMesh = new THREE.Mesh(clothGeo, clothMat);
      clothMesh.position.y = 0.38;
      clothMesh.castShadow = !isSoftwareGl;
      clothMesh.receiveShadow = true;
      group.add(clothMesh);

      const labelTex = createTableLabelTexture(t.label, t.isReserve);
      labelTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const labelMesh = new THREE.Mesh(
        centerpieceGeo,
        new THREE.MeshStandardMaterial({
          map: labelTex,
          color: 0xffffff,
          roughness: 0.38,
          metalness: 0.15,
          transparent: true,
          opacity: t.isActive ? 1 : 0.55,
        }),
      );
      labelMesh.position.y = 0.8;
      group.add(labelMesh);

      // Reserve ghost dashed outline when inactive
      const ghostRing = new THREE.Mesh(
        ghostGeo,
        new THREE.MeshBasicMaterial({
          color: 0xa6ff36,
          transparent: true,
          opacity: t.isReserve && !t.isActive ? 0.65 : 0,
        }),
      );
      ghostRing.rotation.x = Math.PI / 2;
      ghostRing.position.y = 0.08;
      group.add(ghostRing);

      // Selection highlight ring
      const selectRing = new THREE.Mesh(
        baseSelectGeo,
        new THREE.MeshBasicMaterial({
          color: 0xa6ff36,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
        }),
      );
      selectRing.rotation.x = -Math.PI / 2;
      selectRing.position.y = 0.065;
      group.add(selectRing);

      // Concentric zone rings (supports multi-zone tables cleanly!)
      const zoneRings: { zone: ZoneType; mesh: THREE.Mesh }[] = [];
      t.zones.forEach((zone, idx) => {
        const innerR = 1.38 + idx * 0.24;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(innerR, innerR + 0.16, 36),
          new THREE.MeshBasicMaterial({
            color: ZONE_COLORS[zone],
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.72,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05 + idx * 0.004;
        group.add(ring);
        zoneRings.push({ zone, mesh: ring });
      });

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.y = 0.8;
      hitMesh.userData = { tableId: t.id };
      group.add(hitMesh);
      interactables.push(hitMesh);

      scene.add(group);
      tableVisuals.set(t.id, {
        id: t.id,
        group,
        hitMesh,
        clothMesh,
        selectRing,
        zoneRings,
        labelMesh,
        ghostRing,
      });
    }

    // InstancedMeshes for 420 chairs & 420 guest indicator beads (ultra fast!)
    const maxSeats = 420;
    const chairSeatGeo = new THREE.BoxGeometry(0.42, 0.1, 0.42);
    const chairBackGeo = new THREE.BoxGeometry(0.42, 0.46, 0.08);
    const guestDotGeo = new THREE.SphereGeometry(0.18, 12, 10);

    const chairSeatInst = new THREE.InstancedMesh(
      chairSeatGeo,
      new THREE.MeshStandardMaterial({ color: 0x3b3f39, roughness: 0.62, metalness: 0.25 }),
      maxSeats,
    );
    const chairBackInst = new THREE.InstancedMesh(
      chairBackGeo,
      new THREE.MeshStandardMaterial({ color: 0x4d534a, roughness: 0.58, metalness: 0.3 }),
      maxSeats,
    );
    const guestDotInst = new THREE.InstancedMesh(
      guestDotGeo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.32,
        metalness: 0.15,
      }),
      maxSeats,
    );
    chairSeatInst.frustumCulled = false;
    chairBackInst.frustumCulled = false;
    guestDotInst.frustumCulled = false;
    scene.add(chairSeatInst);
    scene.add(chairBackInst);
    scene.add(guestDotInst);

    // Solving Laser Scan Bar (glides across hall when solving)
    const scanBar = new THREE.Mesh(
      new THREE.BoxGeometry(HALL_BOUNDS.width - 2, 0.2, 0.65),
      new THREE.MeshBasicMaterial({ color: 0xa6ff36, transparent: true, opacity: 0.78 }),
    );
    scanBar.position.set(0, 1.5, 16);
    scanBar.visible = false;
    scene.add(scanBar);

    // Container for Before/After curved diff lines
    const diffGroup = new THREE.Group();
    scene.add(diffGroup);

    // Render-on-demand scheduler + paced animation loop
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let scanPhase = 0;

    const syncSceneData = () => {
      const {
        state: curState,
        beforeState: bState,
        comparisonView: viewMode,
        diffEntries: diffs,
        selectedTableId: selId,
        zoneVisibility: zonesVis,
      } = propsRef.current;

      const activeState = viewMode === 'before' && bState ? bState : curState;
      const movedIds = new Set(diffs.map((d) => d.guestId));
      const changedTables = new Set<string>();
      if (viewMode === 'diff') {
        for (const d of diffs) {
          if (d.fromTableId) changedTables.add(d.fromTableId);
          if (d.toTableId) changedTables.add(d.toTableId);
        }
      }

      // Build quick map of tableId -> seatIndex -> Guest
      const seatGuestMap = new Map<string, typeof activeState.guests[number]>();
      for (const g of activeState.guests) {
        if (g.tableId && g.seatIndex !== null) {
          seatGuestMap.set(`${g.tableId}:${g.seatIndex}`, g);
        }
      }

      let seatIdxCounter = 0;
      for (const t of activeState.tables) {
        const vis = tableVisuals.get(t.id);
        if (!vis) continue;

        const isSel = t.id === selId;
        const isMutedInDiff =
          viewMode === 'diff' && diffs.length > 0 && !changedTables.has(t.id) && !isSel;

        // Update tablecloth opacity & color
        const clothMat = vis.clothMesh.material as THREE.MeshStandardMaterial;
        clothMat.opacity = t.isActive ? (isMutedInDiff ? 0.3 : 1.0) : 0.08;
        clothMat.color.setHex(
          isSel
            ? 0xe1ff9b
            : t.isReserve && t.isActive
              ? 0xc8ff80
              : 0xe9ece5,
        );

        const labelMat = vis.labelMesh.material as THREE.MeshStandardMaterial;
        labelMat.opacity = t.isActive ? (isMutedInDiff ? 0.45 : 1.0) : 0.6;

        const ghostMat = vis.ghostRing.material as THREE.MeshBasicMaterial;
        ghostMat.opacity = t.isReserve && !t.isActive ? 0.68 : 0;

        const selMat = vis.selectRing.material as THREE.MeshBasicMaterial;
        selMat.opacity = isSel ? 0.95 : 0;

        // Update zone rings visibility
        for (const zr of vis.zoneRings) {
          const zMat = zr.mesh.material as THREE.MeshBasicMaterial;
          const visible = zonesVis[zr.zone] && (t.isActive || t.isReserve);
          zr.mesh.visible = visible;
          zMat.opacity = isMutedInDiff ? 0.16 : isSel ? 1.0 : 0.72;
        }

        // Populate 10 chairs & guest indicator dots per table
        const radius = 1.66;
        for (let s = 0; s < t.capacity; s++) {
          if (seatIdxCounter >= maxSeats) break;
          const angle = (s / t.capacity) * Math.PI * 2;
          const cx = t.position.x + Math.cos(angle) * radius;
          const cz = t.position.z + Math.sin(angle) * radius;

          if (!t.isActive) {
            // Hide chairs for inactive reserve tables cleanly by scaling to 0
            _pos.set(0, -10, 0);
            _scale.set(0, 0, 0);
            _quat.identity();
            _mat4.compose(_pos, _quat, _scale);
            chairSeatInst.setMatrixAt(seatIdxCounter, _mat4);
            chairBackInst.setMatrixAt(seatIdxCounter, _mat4);
            guestDotInst.setMatrixAt(seatIdxCounter, _mat4);
            seatIdxCounter++;
            continue;
          }

          // Seat facing center
          _euler.set(0, -angle + Math.PI / 2, 0);
          _quat.setFromEuler(_euler);
          _scale.set(1, 1, 1);

          _pos.set(cx, 0.44, cz);
          _mat4.compose(_pos, _quat, _scale);
          chairSeatInst.setMatrixAt(seatIdxCounter, _mat4);

          const bx = t.position.x + Math.cos(angle) * (radius + 0.18);
          const bz = t.position.z + Math.sin(angle) * (radius + 0.18);
          _pos.set(bx, 0.7, bz);
          _mat4.compose(_pos, _quat, _scale);
          chairBackInst.setMatrixAt(seatIdxCounter, _mat4);

          // Guest indicator bead
          const occupant = seatGuestMap.get(`${t.id}:${s}`);
          if (occupant) {
            const isMovedOrNew = movedIds.has(occupant.id);
            const dotScale =
              viewMode === 'diff' && isMovedOrNew
                ? 1.45
                : isMutedInDiff
                  ? 0.65
                  : occupant.isLocked
                    ? 1.2
                    : 1.0;
            _pos.set(cx, 0.72, cz);
            _scale.setScalar(dotScale);
            _mat4.compose(_pos, _quat, _scale);
            guestDotInst.setMatrixAt(seatIdxCounter, _mat4);

            if (viewMode === 'diff' && isMovedOrNew) {
              _color.setHex(0xa6ff36);
            } else if (occupant.addedViaRsvp) {
              _color.setHex(0xa6ff36);
            } else if (occupant.needsWheelchair) {
              _color.setHex(0x38bdf8);
            } else if (occupant.needsWarm || occupant.ageGroup === 'elderly') {
              _color.setHex(0xf59e0b);
            } else if (occupant.isLocked) {
              _color.setHex(0xe879f9);
            } else {
              _color.setHex(isMutedInDiff ? 0x4b4f49 : 0xe4e8df);
            }
            guestDotInst.setColorAt(seatIdxCounter, _color);
          } else {
            // Empty available seat (small dim ring)
            _pos.set(0, -10, 0);
            _scale.set(0, 0, 0);
            _mat4.compose(_pos, _quat, _scale);
            guestDotInst.setMatrixAt(seatIdxCounter, _mat4);
          }
          seatIdxCounter++;
        }
      }

      chairSeatInst.instanceMatrix.needsUpdate = true;
      chairBackInst.instanceMatrix.needsUpdate = true;
      guestDotInst.instanceMatrix.needsUpdate = true;
      if (guestDotInst.instanceColor) guestDotInst.instanceColor.needsUpdate = true;

      // Zone floor heater/cold glows follow zoneVisibility toggles
      heaterGlowMeshes.forEach((m) => (m.visible = zonesVis.warm));
      coldGlowMeshes.forEach((m) => (m.visible = zonesVis.cold));

      // Clear & rebuild Before/After curved diff lines
      while (diffGroup.children.length > 0) {
        const child = diffGroup.children[0] as THREE.Mesh;
        diffGroup.remove(child);
        if (child.geometry) child.geometry.dispose();
        if (child.material && !Array.isArray(child.material)) child.material.dispose();
      }

      if (viewMode === 'diff' && diffs.length > 0) {
        const tablePosMap = new Map(activeState.tables.map((t) => [t.id, t.position]));
        for (const d of diffs) {
          if (!d.fromTableId || !d.toTableId || d.fromTableId === d.toTableId) continue;
          const p0 = tablePosMap.get(d.fromTableId);
          const p1 = tablePosMap.get(d.toTableId);
          if (!p0 || !p1) continue;
          const mid = new THREE.Vector3((p0.x + p1.x) / 2, 4.8, (p0.z + p1.z) / 2);
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(p0.x, 1.1, p0.z),
            mid,
            new THREE.Vector3(p1.x, 1.1, p1.z),
          );
          const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.08, 6, false);
          const tubeMat = new THREE.MeshBasicMaterial({
            color: 0xa6ff36,
            transparent: true,
            opacity: 0.88,
          });
          diffGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
        }
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        let needsFollowUp = false;

        if (camTransitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 6.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 6.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 6.5, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredLookAt.x, 6.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredLookAt.y, 6.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredLookAt.z, 6.5, dt);

          const dist =
            camera.position.distanceTo(desiredCamPos) +
            controls.target.distanceTo(desiredLookAt);
          if (dist < 0.08) {
            camTransitionActive = false;
          } else {
            needsFollowUp = true;
          }
        }

        if (propsRef.current.isSolving) {
          scanBar.visible = true;
          scanPhase += dt * 1.45;
          scanBar.position.z = 16 - ((scanPhase % 1) * 32);
          needsFollowUp = true;
        } else {
          scanBar.visible = false;
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsFollowUp) {
            requestRender();
          }
        };
        if (isSoftwareGl) {
          scheduleAfterDraw(renderer.getContext(), done, regTimer, 80);
        } else {
          done();
        }
      });
    };

    syncSceneRef.current = () => {
      syncSceneData();
      requestRender();
    };
    setCameraTargetRef.current = (pos: THREE.Vector3, look: THREE.Vector3) => {
      desiredCamPos.copy(pos);
      desiredLookAt.copy(look);
      camTransitionActive = true;
      requestRender();
    };

    // Cancel camera animation when user drags/zooms manually
    controls.addEventListener('start', () => {
      camTransitionActive = false;
    });
    controls.addEventListener('change', () => {
      requestRender();
    });

    // Pointer hover & click raycasting
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverEmit = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverEmit < 60) return;
      lastHoverEmit = now;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects(interactables, false);
      if (hits.length > 0) {
        const tableId = hits[0].object.userData.tableId as string;
        const table = propsRef.current.state.tables.find((t) => t.id === tableId);
        if (table) {
          renderer.domElement.style.cursor = 'pointer';
          propsRef.current.onHoverTable({
            table,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          });
          return;
        }
      }
      renderer.domElement.style.cursor = 'grab';
      propsRef.current.onHoverTable(null);
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // drag/orbit, not click

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects(interactables, false);
      if (hits.length > 0) {
        const tableId = hits[0].object.userData.tableId as string;
        propsRef.current.onSelectTable(tableId);
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', () => propsRef.current.onHoverTable(null));

    const handleResize = () => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 300);
      const h = Math.max(container.clientHeight, 300);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
      propsRef.current.onWebGLUnavailable();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    // Initial render
    syncSceneData();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      envTex.dispose();
      floorTex.dispose();
      warmGlowTex.dispose();
      coldGlowTex.dispose();
      limeGlowTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else if (m) m.dispose();
      });
      renderer.dispose();
    };
  }, []);

  // Re-sync instanced scene data whenever state, zones, comparison, or selection updates
  useEffect(() => {
    syncSceneRef.current?.();
  }, [state, beforeState, comparisonView, diffEntries, selectedTableId, zoneVisibility, isSolving]);

  const hasMountedFocusRef = useRef(false);

  // Camera mode presets & reset trigger
  useEffect(() => {
    if (!setCameraTargetRef.current) return;
    if (cameraMode === 'top') {
      setCameraTargetRef.current(
        new THREE.Vector3(0, 56, 0.2),
        new THREE.Vector3(0, 0, 0.2),
      );
    } else {
      setCameraTargetRef.current(
        new THREE.Vector3(0, 38, 43),
        new THREE.Vector3(0, 0.0, 0.6),
      );
    }
  }, [cameraMode, resetCounter]);

  // Smoothly focus camera on selected table ONLY after user clicks a table
  useEffect(() => {
    if (!hasMountedFocusRef.current) {
      hasMountedFocusRef.current = true;
      return;
    }
    if (!selectedTableId || !setCameraTargetRef.current) return;
    const t = state.tables.find((x) => x.id === selectedTableId);
    if (!t) return;
    const offsetZ = cameraMode === 'top' ? 0.2 : 12.0;
    const offsetY = cameraMode === 'top' ? 22 : 13.0;
    const offsetX = cameraMode === 'top' ? 0 : t.position.x > 0 ? 5.5 : -5.5;
    setCameraTargetRef.current(
      new THREE.Vector3(t.position.x + offsetX, offsetY, t.position.z + offsetZ),
      new THREE.Vector3(t.position.x, 0.6, t.position.z),
    );
  }, [selectedTableId]);

  if (contextLost) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0d0f0c] p-6 text-center text-sm text-[#F5F7F2]/75">
        WebGL rendering context paused. Switch to the 2D Map view above to continue planning.
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      data-testid="venue-3d-canvas"
      className="h-full w-full cursor-grab active:cursor-grabbing touch-none"
      aria-label="Interactive 3D Banquet Hall Venue"
    />
  );
}
