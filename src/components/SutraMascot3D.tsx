import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { MascotState } from '../types/seating';
import { detectSoftwareGl, isWebGLAvailable, scheduleAfterDraw } from '../utils/webgl';

interface SutraMascot3DProps {
  state: MascotState;
  compact?: boolean;
  className?: string;
}

/** Generates a plush procedural lime fur texture (albedo + bump) on an offscreen canvas */
function createFurTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  cCtx.fillStyle = '#58C406';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#606060';
  bCtx.fillRect(0, 0, size, size);

  // Layered directional plush fur strokes
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 6 + Math.random() * 14;
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.65;
    const ex = x + Math.cos(angle) * len;
    const ey = y + Math.sin(angle) * len;
    const shade = Math.random();

    if (shade > 0.62) {
      cCtx.strokeStyle = 'rgba(176, 255, 58, 0.65)';
      bCtx.strokeStyle = 'rgba(240, 240, 240, 0.55)';
    } else if (shade > 0.25) {
      cCtx.strokeStyle = 'rgba(128, 228, 22, 0.65)';
      bCtx.strokeStyle = 'rgba(180, 180, 180, 0.5)';
    } else {
      cCtx.strokeStyle = 'rgba(42, 118, 4, 0.65)';
      bCtx.strokeStyle = 'rgba(40, 40, 40, 0.45)';
    }
    cCtx.lineWidth = 1.2 + Math.random() * 1.4;
    cCtx.beginPath();
    cCtx.moveTo(x, y);
    cCtx.lineTo(ex, ey);
    cCtx.stroke();

    bCtx.lineWidth = 1.4;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(ex, ey);
    bCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  return { map, bumpMap };
}

export function SutraMascot3D({ state, compact = false, className = '' }: SutraMascot3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<MascotState>(state);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [fallback, setFallback] = useState(false);

  stateRef.current = state;

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (!isWebGLAvailable()) {
      setFallback(true);
      return;
    }

    const isSoftwareGl = detectSoftwareGl();
    let disposed = false;
    let rafId = 0;
    const timers: number[] = [];
    const regTimer = (id: number) => timers.push(id);

    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 260);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallback(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, compact ? 1.15 : 1.38, compact ? 5.2 : 5.35);
    camera.lookAt(0, 0.72, 0);

    // 3-point warm/cool studio lighting calibrated for saturated electric lime fur
    const hemi = new THREE.HemisphereLight(0xd9f2ff, 0x101c08, 0.58);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7e2, 1.55);
    keyLight.position.set(4.5, 6.2, 5.0);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -3;
      keyLight.shadow.camera.right = 3;
      keyLight.shadow.camera.top = 3;
      keyLight.shadow.camera.bottom = -1;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xa6ff36, 1.45);
    rimLight.position.set(-4.2, 3.0, -3.5);
    scene.add(rimLight);

    // Procedural plush fur textures
    const { map: furMap, bumpMap: furBump } = createFurTextures();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    furMap.anisotropy = maxAniso;

    const furMat = new THREE.MeshPhysicalMaterial({
      color: 0xdfffa8,
      map: furMap,
      bumpMap: furBump,
      bumpScale: 0.11,
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.55,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xa6ff36),
    });

    const tuftMat = new THREE.MeshPhysicalMaterial({
      color: 0x76de12,
      bumpMap: furBump,
      bumpScale: 0.08,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.45,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(0xb8ff54),
    });

    const bellyMat = new THREE.MeshPhysicalMaterial({
      color: 0xaef744,
      bumpMap: furBump,
      bumpScale: 0.06,
      roughness: 0.94,
      sheen: 0.4,
      sheenColor: new THREE.Color(0xe1ff9b),
    });

    const glassFrameMat = new THREE.MeshPhysicalMaterial({
      color: 0x101210,
      metalness: 0.85,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });

    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x050705,
      metalness: 0.92,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      emissive: 0x162b05,
      emissiveIntensity: 0.35,
    });

    const accentMetalMat = new THREE.MeshStandardMaterial({
      color: 0xa6ff36,
      metalness: 0.78,
      roughness: 0.22,
    });

    const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf5f7f2, roughness: 0.2 });
    const pupilMat = new THREE.MeshStandardMaterial({ color: 0x090909, roughness: 0.1 });

    // Grounded contact shadow disc
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sCtx = shadowCanvas.getContext('2d')!;
    const grad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0,0,0,0.68)');
    grad.addColorStop(0.6, 'rgba(0,0,0,0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.55, 32),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -0.34;
    scene.add(shadowDisc);

    // Subtle neon studio ring pedestal below SUTRA
    const ringGeo = new THREE.TorusGeometry(1.22, 0.025, 12, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xa6ff36, transparent: true, opacity: 0.65 });
    const floorRing = new THREE.Mesh(ringGeo, ringMat);
    floorRing.rotation.x = Math.PI / 2;
    floorRing.position.y = -0.32;
    scene.add(floorRing);

    // Master character group
    const root = new THREE.Group();
    root.position.y = 0.0;
    scene.add(root);

    // Body (plump pear silhouette)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 32, 24), furMat);
    body.scale.set(1.0, 1.08, 0.88);
    body.position.set(0, 0.62, 0);
    body.castShadow = !isSoftwareGl;
    root.add(body);

    // Soft lighter belly patch
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 20), bellyMat);
    belly.scale.set(0.92, 0.92, 0.45);
    belly.position.set(0, 0.56, 0.64);
    root.add(belly);

    // Textured fur tufts around shoulders & back for organic plush silhouette
    const tuftGeo = new THREE.ConeGeometry(0.18, 0.42, 10);
    const tuftOffsets = [
      [-0.78, 0.95, 0.12, 0.6, 0.9],
      [0.78, 0.95, 0.12, -0.6, 0.9],
      [-0.86, 0.58, 0.0, 1.1, 0.85],
      [0.86, 0.58, 0.0, -1.1, 0.85],
      [-0.55, 1.24, -0.25, 0.4, 0.95],
      [0.55, 1.24, -0.25, -0.4, 0.95],
      [0.0, 1.32, -0.35, -0.2, 1.05],
    ];
    for (const [tx, ty, tz, rz, sc] of tuftOffsets) {
      const tuft = new THREE.Mesh(tuftGeo, tuftMat);
      tuft.position.set(tx, ty, tz);
      tuft.rotation.z = rz;
      tuft.scale.setScalar(sc);
      root.add(tuft);
    }

    // Stubby grounded feet
    const footGeo = new THREE.SphereGeometry(0.32, 18, 14);
    const leftFoot = new THREE.Mesh(footGeo, tuftMat);
    leftFoot.scale.set(0.9, 0.55, 1.35);
    leftFoot.position.set(-0.44, -0.18, 0.2);
    root.add(leftFoot);

    const rightFoot = new THREE.Mesh(footGeo, tuftMat);
    rightFoot.scale.set(0.9, 0.55, 1.35);
    rightFoot.position.set(0.44, -0.18, 0.2);
    root.add(rightFoot);

    // Head pivot (cursor tracking + nodding)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.36, 0.04);
    root.add(headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.66, 30, 22), furMat);
    head.scale.set(1.08, 0.96, 0.95);
    head.castShadow = !isSoftwareGl;
    headPivot.add(head);

    // Expressive crown fur tufts (mohawk-like plush crest)
    for (let i = -2; i <= 2; i++) {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34 - Math.abs(i) * 0.04, 10), tuftMat);
      crest.position.set(i * 0.16, 0.62 - Math.abs(i) * 0.05, -0.02 + Math.abs(i) * 0.03);
      crest.rotation.z = -i * 0.25;
      crest.rotation.x = 0.18;
      headPivot.add(crest);
    }

    // Fuzzy rounded ears
    const earGeo = new THREE.SphereGeometry(0.24, 16, 14);
    const leftEar = new THREE.Mesh(earGeo, tuftMat);
    leftEar.scale.set(0.85, 1.25, 0.55);
    leftEar.position.set(-0.62, 0.38, -0.04);
    leftEar.rotation.z = 0.48;
    headPivot.add(leftEar);

    const rightEar = new THREE.Mesh(earGeo, tuftMat);
    rightEar.scale.set(0.85, 1.25, 0.55);
    rightEar.position.set(0.62, 0.38, -0.04);
    rightEar.rotation.z = -0.48;
    headPivot.add(rightEar);

    // Eyes (visible when lowering glasses in conflict/thinking mode)
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(0, 0.08, 0.56);
    headPivot.add(eyeGroup);

    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 14), eyeWhiteMat);
    leftEye.position.set(-0.22, 0, 0);
    eyeGroup.add(leftEye);
    const leftPupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), pupilMat);
    leftPupil.position.set(0, 0, 0.075);
    leftEye.add(leftPupil);

    const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 14), eyeWhiteMat);
    rightEye.position.set(0.22, 0, 0);
    eyeGroup.add(rightEye);
    const rightPupil = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), pupilMat);
    rightPupil.position.set(0, 0, 0.075);
    rightEye.add(rightPupil);

    // Sleek glossy sculpted designer sunglasses (rounded pill silhouette + metallic rim)
    const glasses = new THREE.Group();
    glasses.position.set(0, 0.07, 0.61);
    headPivot.add(glasses);

    const roundedLensGeo = new THREE.CylinderGeometry(0.18, 0.16, 0.06, 24);
    const leftLens = new THREE.Mesh(roundedLensGeo, lensMat);
    leftLens.rotation.x = Math.PI / 2;
    leftLens.scale.set(1.22, 1.0, 0.88);
    leftLens.position.set(-0.24, 0, 0.025);
    leftLens.rotation.z = 0.08;
    glasses.add(leftLens);

    const rightLens = new THREE.Mesh(roundedLensGeo, lensMat);
    rightLens.rotation.x = Math.PI / 2;
    rightLens.scale.set(1.22, 1.0, 0.88);
    rightLens.position.set(0.24, 0, 0.025);
    rightLens.rotation.z = -0.08;
    glasses.add(rightLens);

    const leftRim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.022, 10, 28), glassFrameMat);
    leftRim.scale.set(1.2, 0.88, 1);
    leftRim.position.set(-0.24, 0, 0.032);
    glasses.add(leftRim);

    const rightRim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.022, 10, 28), glassFrameMat);
    rightRim.scale.set(1.2, 0.88, 1);
    rightRim.position.set(0.24, 0, 0.032);
    glasses.add(rightRim);

    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 10), accentMetalMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.05, 0.045);
    glasses.add(bridge);

    // Friendly warm smile arc
    const smileGeo = new THREE.TorusGeometry(0.15, 0.026, 8, 22, Math.PI);
    const smileMat = new THREE.MeshStandardMaterial({ color: 0x0f1a04, roughness: 0.4 });
    const smile = new THREE.Mesh(smileGeo, smileMat);
    smile.position.set(0, -0.18, 0.61);
    smile.rotation.z = Math.PI;
    headPivot.add(smile);

    // Left arm holding holographic miniature seating tablet / circular wedding table
    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.88, 0.85, 0.12);
    root.add(leftArmPivot);

    const armGeo = new THREE.CapsuleGeometry(0.18, 0.42, 10, 14);
    const leftArm = new THREE.Mesh(armGeo, tuftMat);
    leftArm.position.set(-0.18, -0.2, 0.18);
    leftArm.rotation.z = 0.52;
    leftArm.rotation.x = -0.68;
    leftArmPivot.add(leftArm);

    // Miniature glowing holographic wedding table tilted clearly toward the viewer
    const holoGroup = new THREE.Group();
    holoGroup.position.set(-0.34, 0.22, 0.66);
    holoGroup.rotation.x = 0.52;
    holoGroup.rotation.z = -0.12;
    leftArmPivot.add(holoGroup);

    const holoDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 0.05, 28),
      new THREE.MeshPhysicalMaterial({
        color: 0xa6ff36,
        emissive: 0xa6ff36,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        transparent: true,
        opacity: 0.85,
      }),
    );
    holoGroup.add(holoDisc);

    const holoRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.016, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xe1ff9b, transparent: true, opacity: 0.85 }),
    );
    holoRing.rotation.x = Math.PI / 2;
    holoGroup.add(holoRing);

    const miniChairGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.09, 8);
    const miniChairMat = new THREE.MeshStandardMaterial({
      color: 0xf5f7f2,
      emissive: 0x3b6600,
      emissiveIntensity: 0.4,
    });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const mc = new THREE.Mesh(miniChairGeo, miniChairMat);
      mc.position.set(Math.cos(a) * 0.5, 0.02, Math.sin(a) * 0.5);
      holoGroup.add(mc);
    }

    // Right arm (waving in welcome, thumbs up in success, pointing in conflict)
    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.88, 0.88, 0.12);
    root.add(rightArmPivot);

    const rightArm = new THREE.Mesh(armGeo, tuftMat);
    rightArm.position.set(0.2, 0.12, 0.12);
    rightArm.rotation.z = -0.58;
    rightArm.rotation.x = -0.25;
    rightArmPivot.add(rightArm);

    // Subtle celebration particles (only visible on 'success' or 'solving')
    const pCount = 24;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const a = (i / pCount) * Math.PI * 2;
      pPos[i * 3] = Math.cos(a) * (1.25 + Math.random() * 0.5);
      pPos[i * 3 + 1] = Math.random() * 2.2;
      pPos[i * 3 + 2] = Math.sin(a) * 0.6;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xa6ff36,
      size: 0.09,
      transparent: true,
      opacity: 0,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // Subtle floating thinking dots
    const dotsGroup = new THREE.Group();
    dotsGroup.position.set(0.92, 2.08, 0.2);
    root.add(dotsGroup);
    const dotMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Mesh(
        new THREE.SphereGeometry(0.065 + i * 0.015, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xa6ff36, transparent: true, opacity: 0.9 }),
      );
      d.position.set(i * 0.22, i * 0.14, 0);
      dotsGroup.add(d);
      dotMeshes.push(d);
    }

    const onResize = () => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 180);
      const h = Math.max(container.clientHeight, 200);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let lastTime = performance.now();
    let elapsed = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const mode = stateRef.current;
      const px = pointerRef.current.x;
      const py = pointerRef.current.y;

      // Breathing & bounce
      const bounceAmp = mode === 'success' ? 0.08 : 0.03;
      const bounceFreq = mode === 'success' ? 6.5 : 2.1;
      root.position.y = Math.sin(elapsed * bounceFreq) * bounceAmp;
      body.scale.y = 1.08 + Math.sin(elapsed * 2.1) * 0.025;

      // Cursor-tracking head & pupils
      const targetRotY =
        mode === 'thinking'
          ? -0.28 + Math.sin(elapsed * 1.4) * 0.06
          : mode === 'conflict'
            ? Math.sin(elapsed * 7.5) * 0.22
            : px * 0.34;
      const targetRotX =
        mode === 'thinking' ? 0.1 : mode === 'solving' ? 0.22 : -py * 0.18;
      headPivot.rotation.y = THREE.MathUtils.damp(headPivot.rotation.y, targetRotY, 6, dt);
      headPivot.rotation.x = THREE.MathUtils.damp(headPivot.rotation.x, targetRotX, 6, dt);

      leftPupil.position.x = px * 0.032;
      rightPupil.position.x = px * 0.032;
      leftPupil.position.y = py * 0.024;
      rightPupil.position.y = py * 0.024;

      // Periodic blink
      const blinkCycle = elapsed % 4.2;
      const eyeScaleY = blinkCycle > 4.02 ? 0.12 : 1.0;
      leftEye.scale.y = THREE.MathUtils.damp(leftEye.scale.y, eyeScaleY, 20, dt);
      rightEye.scale.y = THREE.MathUtils.damp(rightEye.scale.y, eyeScaleY, 20, dt);

      // Glasses position subtly lowers in conflict/thinking so expressive eyes shine
      glasses.position.y = THREE.MathUtils.damp(
        glasses.position.y,
        mode === 'conflict' ? -0.05 : 0.04,
        6,
        dt,
      );

      // Right arm animation states
      let targetRightZ = 0;
      let targetRightX = 0;
      if (mode === 'welcome' || mode === 'idle') {
        targetRightZ = 0.25 + Math.sin(elapsed * (mode === 'welcome' ? 6.0 : 2.0)) * (mode === 'welcome' ? 0.32 : 0.08);
        targetRightX = mode === 'welcome' ? -0.35 : -0.1;
      } else if (mode === 'success') {
        targetRightZ = 0.55 + Math.sin(elapsed * 8) * 0.12;
        targetRightX = -0.5;
      } else if (mode === 'conflict') {
        targetRightZ = -0.4;
        targetRightX = -0.65;
      } else if (mode === 'solving') {
        targetRightZ = -0.55 + Math.sin(elapsed * 5) * 0.18;
        targetRightX = -0.7;
      }
      rightArmPivot.rotation.z = THREE.MathUtils.damp(rightArmPivot.rotation.z, targetRightZ, 8, dt);
      rightArmPivot.rotation.x = THREE.MathUtils.damp(rightArmPivot.rotation.x, targetRightX, 8, dt);

      // Holographic miniature table spin
      holoGroup.rotation.y += dt * (mode === 'solving' ? 3.8 : 0.9);
      holoGroup.position.y = 0.16 + Math.sin(elapsed * 3.0) * 0.045;
      holoRing.rotation.z = elapsed * (mode === 'solving' ? 2.4 : 0.5);

      // Thinking dots visibility
      dotsGroup.visible = mode === 'thinking';
      if (dotsGroup.visible) {
        dotMeshes.forEach((d, idx) => {
          d.position.y = idx * 0.14 + Math.sin(elapsed * 5 + idx * 0.8) * 0.045;
        });
      }

      // Celebration particles
      const showParticles = mode === 'success' || mode === 'solving';
      particleMat.opacity = THREE.MathUtils.damp(particleMat.opacity, showParticles ? 0.9 : 0, 5, dt);
      if (showParticles) {
        particles.rotation.y += dt * 1.1;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        scheduleAfterDraw(renderer.getContext(), tick, regTimer, 110);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      envTex.dispose();
      furMap.dispose();
      furBump.dispose();
      shadowTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((x) => x.dispose());
        else if (m) m.dispose();
      });
      renderer.dispose();
    };
  }, [compact]);

  if (fallback) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-3xl border border-[#A6FF36]/25 bg-[#12160F] p-6 text-center ${className}`}
        aria-label="SUTRA Mascot Fallback"
      >
        <div className="flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-[#E1FF9B] via-[#A6FF36] to-[#63BA08] shadow-[0_12px_36px_rgba(166,255,54,0.3)]">
          <div className="flex gap-2">
            <span className="h-3 w-7 rounded-full bg-[#090909]" />
            <span className="h-3 w-7 rounded-full bg-[#090909]" />
          </div>
        </div>
        <p className="mt-4 font-[family-name:var(--font-display)] text-sm font-bold text-[#F5F7F2]">
          SUTRA Assistant
        </p>
        <p className="mt-1 text-xs text-[#F5F7F2]/60 capitalize">State: {state}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid="sutra-mascot-canvas"
      data-mascot-state={state}
      className={`relative w-full h-full min-h-[260px] select-none ${className}`}
      aria-label={`SUTRA 3D seating mascot in ${state} state`}
    />
  );
}
