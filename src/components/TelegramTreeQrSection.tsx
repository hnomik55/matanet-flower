import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import QRCode from 'qrcode';
import { ArrowUpRight, Flower2, Hand, Link2, Send, Sparkles, Wind } from 'lucide-react';
import type { ShopSettings } from '../types/bouquet';

interface TelegramTreeQrSectionProps {
  settings: ShopSettings;
}

type WeatherMode = 'spring' | 'bloom' | 'breeze';

interface SakuraPalette {
  id: string;
  label: string;
  swatch: string;
  main: string;
  mid: string;
  light: string;
  qr: string;
}

const SAKURA_PALETTES: SakuraPalette[] = [
  {
    id: 'pink',
    label: 'Сакура',
    swatch: '#f08db4',
    main: '#eb7aa7',
    mid: '#f6acc8',
    light: '#fff2f7',
    qr: '#d65c8c',
  },
  {
    id: 'purple',
    label: 'Сирень',
    swatch: '#9b74e8',
    main: '#8a5fe0',
    mid: '#b698f2',
    light: '#f1ebff',
    qr: '#6f46c9',
  },
  {
    id: 'red',
    label: 'Мак',
    swatch: '#dc4a4a',
    main: '#d43f3f',
    mid: '#f07d7d',
    light: '#ffebeb',
    qr: '#c42e2e',
  },
  {
    id: 'gold',
    label: 'Золото',
    swatch: '#e8b34a',
    main: '#dfa538',
    mid: '#f5cf7a',
    light: '#fff6de',
    qr: '#c4861d',
  },
  {
    id: 'blue',
    label: 'Небо',
    swatch: '#3c7ee0',
    main: '#3172d6',
    mid: '#79aaf0',
    light: '#eaf2ff',
    qr: '#2560bf',
  },
  {
    id: 'white',
    label: 'Белый',
    swatch: '#f4f0ee',
    main: '#e8e0dc',
    mid: '#f7f3f0',
    light: '#ffffff',
    qr: '#2b2427',
  },
];

function createSeededRandom(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createTiledPedestalTexture(gridCount: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#faf4f0';
  ctx.fillRect(0, 0, size, size);

  const step = size / gridCount;
  ctx.strokeStyle = 'rgba(130, 108, 98, 0.16)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i <= gridCount; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createTaperedBranch(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  radialSegments = 8,
  tubularSegments = 16
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, 1, radialSegments, false);
  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, center);
    const radius = rStart + (rEnd - rStart) * Math.pow(t, 0.85);
    for (let j = 0; j <= radialSegments; j++) {
      const idx = i * (radialSegments + 1) + j;
      v.fromBufferAttribute(pos, idx);
      v.sub(center).multiplyScalar(radius).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

interface VoxelItem {
  treePos: THREE.Vector3;
  treeScale: number;
  treeRot: THREE.Euler;
  qrPos: THREE.Vector3;
  qrScale: number;
  usedInQr: boolean;
  toneIdx: 0 | 1 | 2;
  phase: number;
  delay: number;
}

export const TelegramTreeQrSection: React.FC<TelegramTreeQrSectionProps> = ({ settings }) => {
  const tgUrl = settings.telegramChannelUrl || 'https://t.me/matanetflower';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [paletteId, setPaletteId] = useState<string>('pink');
  const [mode, setMode] = useState<WeatherMode>('spring');
  const [isQrMode, setIsQrMode] = useState(false);

  const paletteRef = useRef<SakuraPalette>(SAKURA_PALETTES[0]);
  const modeRef = useRef<WeatherMode>('spring');
  const targetMorphRef = useRef<number>(0);
  const recolorFnRef = useRef<((pal: SakuraPalette, morphVal: number) => void) | null>(null);

  const activePalette = SAKURA_PALETTES.find((p) => p.id === paletteId) || SAKURA_PALETTES[0];
  paletteRef.current = activePalette;
  modeRef.current = mode;
  targetMorphRef.current = isQrMode ? 1 : 0;

  useEffect(() => {
    recolorFnRef.current?.(activePalette, isQrMode ? 1 : 0);
  }, [activePalette, isQrMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rand = createSeededRandom(20261130);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(0, 6.2, 8.8);
    camera.lookAt(0, 1.35, 0);

    // Soft daylight studio lighting (matching Sakura QR)
    const hemi = new THREE.HemisphereLight(0xfff8f5, 0xdcc6bc, 1.45);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf6, 1.55);
    keyLight.position.set(5.5, 10.5, 6.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(512, 512);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 26;
    const sc = 6.2;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.radius = 4;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffe8ee, 0.5);
    fillLight.position.set(-6, 4, -4);
    scene.add(fillLight);

    // Soft ground plane to catch shadows onto the blush-cream page
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.ShadowMaterial({ opacity: 0.13, color: 0x5c3e36 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.02;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    // Root diorama group (rotates smoothly during QR morph)
    const diorama = new THREE.Group();
    scene.add(diorama);

    // 1. Build real QR bit matrix for shop's Telegram channel
    const qr = QRCode.create(tgUrl, { errorCorrectionLevel: 'M' });
    const qrSize = qr.modules.size;
    const pedSize = 4.6;
    const qrSpan = 3.85;
    const cellSize = qrSpan / qrSize;

    // Square tiled cream pedestal
    const pedTex = createTiledPedestalTexture(qrSize + 4);
    const pedGeo = new THREE.BoxGeometry(pedSize, 0.16, pedSize);
    const pedMatTop = new THREE.MeshStandardMaterial({
      map: pedTex,
      roughness: 0.72,
      metalness: 0.02,
    });
    const pedMatSide = new THREE.MeshStandardMaterial({
      color: '#ece0d9',
      roughness: 0.78,
      metalness: 0.02,
    });
    const pedestal = new THREE.Mesh(pedGeo, [
      pedMatSide,
      pedMatSide,
      pedMatTop,
      pedMatSide,
      pedMatSide,
      pedMatSide,
    ]);
    pedestal.position.y = 0.08;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    diorama.add(pedestal);

    // 2. Sculpted gnarled bonsai trunk + splayed roots
    const trunkGroup = new THREE.Group();
    const barkMat = new THREE.MeshStandardMaterial({
      color: '#52392d',
      roughness: 0.88,
      metalness: 0.02,
    });

    const mainTrunkPts = [
      new THREE.Vector3(0.05, 0.12, 0.02),
      new THREE.Vector3(-0.18, 0.65, 0.08),
      new THREE.Vector3(-0.08, 1.28, -0.05),
      new THREE.Vector3(0.14, 1.85, 0.04),
      new THREE.Vector3(0.02, 2.38, -0.04),
    ];
    const mainTrunk = new THREE.Mesh(createTaperedBranch(mainTrunkPts, 0.34, 0.14, 10, 18), barkMat);
    mainTrunk.castShadow = true;
    mainTrunk.receiveShadow = true;
    trunkGroup.add(mainTrunk);

    // 5 splayed bonsai roots gripping the pedestal
    const rootAngles = [0.2, 1.45, 2.75, 4.0, 5.25];
    for (const a of rootAngles) {
      const rLen = 0.72 + rand() * 0.25;
      const pts = [
        new THREE.Vector3(Math.cos(a) * 0.12, 0.42, Math.sin(a) * 0.12),
        new THREE.Vector3(Math.cos(a) * rLen * 0.55, 0.22, Math.sin(a) * rLen * 0.55),
        new THREE.Vector3(Math.cos(a) * rLen, 0.16, Math.sin(a) * rLen),
      ];
      const rootMesh = new THREE.Mesh(createTaperedBranch(pts, 0.13, 0.03, 7, 10), barkMat);
      rootMesh.castShadow = true;
      trunkGroup.add(rootMesh);
    }

    // Major sculptural branches reaching into the canopy
    const branchSpecs: { pts: THREE.Vector3[]; r0: number; r1: number; tip: THREE.Vector3; radius: number }[] = [
      {
        pts: [
          new THREE.Vector3(-0.1, 1.45, 0.02),
          new THREE.Vector3(-0.85, 1.92, 0.28),
          new THREE.Vector3(-1.45, 2.38, 0.36),
        ],
        r0: 0.15,
        r1: 0.05,
        tip: new THREE.Vector3(-1.55, 2.55, 0.35),
        radius: 0.88,
      },
      {
        pts: [
          new THREE.Vector3(0.08, 1.62, -0.02),
          new THREE.Vector3(0.88, 2.02, 0.22),
          new THREE.Vector3(1.52, 2.35, 0.18),
        ],
        r0: 0.15,
        r1: 0.05,
        tip: new THREE.Vector3(1.55, 2.5, 0.18),
        radius: 0.9,
      },
      {
        pts: [
          new THREE.Vector3(-0.04, 1.72, -0.05),
          new THREE.Vector3(-0.55, 2.35, -0.68),
          new THREE.Vector3(-0.98, 2.82, -0.95),
        ],
        r0: 0.13,
        r1: 0.045,
        tip: new THREE.Vector3(-0.95, 2.95, -0.88),
        radius: 0.85,
      },
      {
        pts: [
          new THREE.Vector3(0.1, 1.78, -0.02),
          new THREE.Vector3(0.65, 2.42, -0.65),
          new THREE.Vector3(1.05, 2.88, -0.85),
        ],
        r0: 0.13,
        r1: 0.045,
        tip: new THREE.Vector3(1.02, 2.98, -0.8),
        radius: 0.84,
      },
      {
        pts: [
          new THREE.Vector3(0.04, 1.92, 0.02),
          new THREE.Vector3(0.12, 2.55, 0.55),
          new THREE.Vector3(0.18, 2.85, 0.88),
        ],
        r0: 0.12,
        r1: 0.045,
        tip: new THREE.Vector3(0.15, 2.92, 0.88),
        radius: 0.82,
      },
      {
        pts: [
          new THREE.Vector3(0.02, 2.15, -0.02),
          new THREE.Vector3(-0.08, 2.75, -0.06),
          new THREE.Vector3(0.02, 3.22, -0.02),
        ],
        r0: 0.14,
        r1: 0.05,
        tip: new THREE.Vector3(0, 3.38, -0.04),
        radius: 1.05,
      },
    ];

    for (const br of branchSpecs) {
      const m = new THREE.Mesh(createTaperedBranch(br.pts, br.r0, br.r1, 8, 12), barkMat);
      m.castShadow = true;
      m.receiveShadow = true;
      trunkGroup.add(m);
    }
    diorama.add(trunkGroup);

    // 3. Collect QR target coordinates on top of the square pedestal
    const qrTargets: THREE.Vector3[] = [];
    for (let row = 0; row < qrSize; row++) {
      for (let col = 0; col < qrSize; col++) {
        if (qr.modules.get(row, col)) {
          const x = -qrSpan / 2 + (col + 0.5) * cellSize;
          const z = -qrSpan / 2 + (row + 0.5) * cellSize;
          qrTargets.push(new THREE.Vector3(x, 0.16 + cellSize * 0.52, z));
        }
      }
    }
    // Shuffle QR targets for organic morphing
    for (let i = qrTargets.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [qrTargets[i], qrTargets[j]] = [qrTargets[j], qrTargets[i]];
    }

    // 4. Generate dense voxelized bonsai blossom clusters + fallen pedestal clusters
    const totalVoxels = Math.max(qrTargets.length + 140, 620);
    const voxels: VoxelItem[] = [];

    for (let i = 0; i < totalVoxels; i++) {
      let treePos: THREE.Vector3;
      let treeScale: number;

      if (i < 42) {
        // Two small fallen petal mounds sitting on the tiled pedestal (just like Sakura QR!)
        const mound = i < 21 ? new THREE.Vector3(-1.12, 0.21, 1.08) : new THREE.Vector3(-1.35, 0.21, -0.82);
        const a = rand() * Math.PI * 2;
        const r = Math.pow(rand(), 0.7) * 0.42;
        treePos = new THREE.Vector3(
          mound.x + Math.cos(a) * r,
          mound.y + (1 - r / 0.45) * 0.12 * rand(),
          mound.z + Math.sin(a) * r
        );
        treeScale = 0.085 + rand() * 0.055;
      } else {
        // Lush rounded bonsai foliage puffs around the 6 branch tips
        const br = branchSpecs[i % branchSpecs.length];
        const u = rand() * Math.PI * 2;
        const v = Math.acos(2 * rand() - 1);
        const rad = Math.pow(rand(), 0.52) * br.radius;
        treePos = new THREE.Vector3(
          br.tip.x + Math.sin(v) * Math.cos(u) * rad * 1.15,
          br.tip.y + Math.cos(v) * rad * 0.72,
          br.tip.z + Math.sin(v) * Math.sin(u) * rad * 1.05
        );
        treeScale = 0.14 + rand() * 0.12;
      }

      const usedInQr = i < qrTargets.length;
      const qrPos = usedInQr ? qrTargets[i] : qrTargets[i % qrTargets.length];
      const toneRoll = rand();
      const toneIdx: 0 | 1 | 2 = toneRoll < 0.5 ? 0 : toneRoll < 0.8 ? 1 : 2;

      voxels.push({
        treePos,
        treeScale,
        treeRot: new THREE.Euler(rand() * 0.7, rand() * 0.9, rand() * 0.7),
        qrPos,
        qrScale: cellSize * 0.96,
        usedInQr,
        toneIdx,
        phase: rand() * Math.PI * 2,
        delay: rand() * 0.22,
      });
    }

    const voxelGeo = new THREE.BoxGeometry(1, 1, 1);
    const voxelMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.56,
      metalness: 0.02,
    });
    const instancedVoxels = new THREE.InstancedMesh(voxelGeo, voxelMat, totalVoxels);
    instancedVoxels.castShadow = true;
    instancedVoxels.receiveShadow = true;
    diorama.add(instancedVoxels);

    // 5. Drifting falling petals in the air
    const PETAL_COUNT = 46;
    const petalGeo = new THREE.BoxGeometry(0.09, 0.03, 0.07);
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.5,
    });
    const instancedPetals = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
    const petals = Array.from({ length: PETAL_COUNT }, () => ({
      x: (rand() - 0.5) * 6.5,
      y: 0.4 + rand() * 4.2,
      z: (rand() - 0.5) * 6.5,
      vx: 0.18 + rand() * 0.28,
      vy: -(0.22 + rand() * 0.35),
      phase: rand() * Math.PI * 2,
      spin: (rand() - 0.5) * 2.2,
    }));
    diorama.add(instancedPetals);

    // Color update helper
    const cMain = new THREE.Color();
    const cMid = new THREE.Color();
    const cLight = new THREE.Color();
    const cQr = new THREE.Color();
    const cOut = new THREE.Color();

    const applyPaletteColors = (pal: SakuraPalette, morphMix: number) => {
      cMain.set(pal.main);
      cMid.set(pal.mid);
      cLight.set(pal.light);
      cQr.set(pal.qr);
      for (let i = 0; i < totalVoxels; i++) {
        const vx = voxels[i];
        const base = vx.toneIdx === 0 ? cMain : vx.toneIdx === 1 ? cMid : cLight;
        cOut.copy(base).lerp(cQr, morphMix);
        instancedVoxels.setColorAt(i, cOut);
      }
      if (instancedVoxels.instanceColor) instancedVoxels.instanceColor.needsUpdate = true;

      for (let i = 0; i < PETAL_COUNT; i++) {
        instancedPetals.setColorAt(i, i % 3 === 0 ? cLight : cMid);
      }
      if (instancedPetals.instanceColor) instancedPetals.instanceColor.needsUpdate = true;
    };

    recolorFnRef.current = applyPaletteColors;
    applyPaletteColors(paletteRef.current, 0);

    // Resize observer
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, rect.width);
      const h = Math.max(280, rect.height);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    // Pointer subtle parallax tilt
    const pointer = { x: 0, y: 0 };
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0) return;
      pointer.x = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
      pointer.y = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
    };
    canvas.addEventListener('pointermove', onPointerMove, { passive: true });

    // Animation loop
    const dummy = new THREE.Object3D();
    const tmpPos = new THREE.Vector3();
    const camTreePos = new THREE.Vector3(0.4, 5.4, 8.2);
    const camQrPos = new THREE.Vector3(0, 8.9, 0.25);
    const lookTree = new THREE.Vector3(0, 1.55, 0);
    const lookQr = new THREE.Vector3(0, 0.16, 0);
    const curLook = new THREE.Vector3().copy(lookTree);

    // Pause WebGL completely when Section 4 is off-screen
    let inView = false;
    const io = new IntersectionObserver(
      (entries) => {
        inView = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.05 }
    );
    io.observe(canvas);

    let morph = targetMorphRef.current;
    let lastColoredMorph = -1;
    let prev = performance.now();
    let rafId = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (!inView || document.hidden) {
        prev = now;
        return;
      }
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const t = now / 1000;

      const target = targetMorphRef.current;
      if (reducedMotion) {
        morph = target;
      } else {
        morph += (target - morph) * Math.min(1, dt * 5.2);
        if (Math.abs(target - morph) < 0.001) morph = target;
      }

      if (Math.abs(morph - lastColoredMorph) > 0.015) {
        applyPaletteColors(paletteRef.current, morph);
        lastColoredMorph = morph;
      }

      const easeCam = morph * morph * (3 - 2 * morph);

      // Camera flies smoothly from isometric bonsai view to top-down scannable QR view
      camera.position.lerpVectors(camTreePos, camQrPos, easeCam);
      curLook.lerpVectors(lookTree, lookQr, easeCam);
      camera.lookAt(curLook);

      // Subtle interactive turntable sway in tree mode; square & crisp in QR mode
      const baseRotY = -0.32 * (1 - easeCam);
      const hoverY = pointer.x * 0.22 * (1 - easeCam * 0.85);
      const idleY = Math.sin(t * 0.45) * 0.06 * (1 - easeCam);
      diorama.rotation.y = baseRotY + hoverY + idleY;

      // Trunk shrinks smoothly into pedestal during QR morph
      const trunkScale = Math.max(0.001, 1 - Math.min(1, morph * 1.55));
      trunkGroup.scale.set(trunkScale, trunkScale, trunkScale);
      trunkGroup.visible = trunkScale > 0.01;

      const weather = modeRef.current;
      const swayMult = weather === 'breeze' ? 2.4 : weather === 'bloom' ? 1.35 : 0.85;
      const bloomScaleMult = weather === 'bloom' ? 1.14 : 1.0;

      for (let i = 0; i < totalVoxels; i++) {
        const vx = voxels[i];
        const lm = Math.max(0, Math.min(1, (morph - vx.delay * 0.6) / (1 - vx.delay * 0.6)));
        const e = lm * lm * (3 - 2 * lm);

        // Arc lift during transition
        const lift = Math.sin(e * Math.PI) * 1.1;
        const sway = (1 - e) * 0.045 * swayMult;

        tmpPos.lerpVectors(vx.treePos, vx.qrPos, e);
        tmpPos.x += Math.sin(t * 1.8 * swayMult + vx.phase) * sway;
        tmpPos.y += lift + Math.cos(t * 1.4 + vx.phase) * sway * 0.4;

        let scVal: number;
        if (vx.usedInQr) {
          scVal = vx.treeScale * bloomScaleMult * (1 - e) + vx.qrScale * e;
        } else {
          scVal = vx.treeScale * bloomScaleMult * Math.max(0.0001, 1 - e * 1.25);
        }

        dummy.position.copy(tmpPos);
        dummy.rotation.set(
          vx.treeRot.x * (1 - e),
          vx.treeRot.y * (1 - e),
          vx.treeRot.z * (1 - e)
        );
        // Slightly flatter 3D extruded tile in QR mode
        dummy.scale.set(scVal, scVal * (1 - e * 0.25), scVal);
        dummy.updateMatrix();
        instancedVoxels.setMatrixAt(i, dummy.matrix);
      }
      instancedVoxels.instanceMatrix.needsUpdate = true;

      // Drifting petals
      const speedMult = weather === 'breeze' ? 2.4 : weather === 'bloom' ? 1.25 : 0.85;
      for (let i = 0; i < PETAL_COUNT; i++) {
        const pt = petals[i];
        pt.x += pt.vx * dt * speedMult;
        pt.y += pt.vy * dt * speedMult;
        if (pt.y < 0.2 || pt.x > 3.6) {
          pt.x = -2.8 + rand() * 4.4;
          pt.y = 3.2 + rand() * 1.5;
          pt.z = (rand() - 0.5) * 4.2;
        }
        const petalFade = Math.max(0.0001, 1 - easeCam * 0.75);
        dummy.position.set(
          pt.x + Math.sin(t * 2 + pt.phase) * 0.14,
          pt.y,
          pt.z + Math.cos(t * 1.7 + pt.phase) * 0.14
        );
        dummy.rotation.set(t * pt.spin, t * pt.spin * 0.7, pt.phase);
        dummy.scale.setScalar(petalFade);
        dummy.updateMatrix();
        instancedPetals.setMatrixAt(i, dummy.matrix);
      }
      instancedPetals.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointermove', onPointerMove);
      ro.disconnect();
      io.disconnect();
      voxelGeo.dispose();
      voxelMat.dispose();
      petalGeo.dispose();
      petalMat.dispose();
      pedGeo.dispose();
      pedTex.dispose();
      renderer.dispose();
    };
  }, [tgUrl]);

  return (
    <section id="telegram" className="mf-sakura-section">
      <div className="mf-container mf-sakura-wrap">
        <div className="mf-sakura-head">
          <h2>Наш Telegram-канал {settings.brandName}</h2>
          <p>
            Нажмите на цветущее 3D-дерево, чтобы оно превратилось в QR-код для перехода в{' '}
            <strong>{settings.telegramChannelHandle}</strong>.
          </p>
        </div>

        <div className="mf-sakura-card">
          <div
            className="mf-sakura-stage"
            onClick={() => setIsQrMode((m) => !m)}
            role="button"
            tabIndex={0}
            aria-label={
              isQrMode
                ? `3D QR-код Telegram-канала ${settings.brandName}. Нажмите, чтобы вернуть дерево`
                : '3D-дерево сакуры. Нажмите, чтобы превратить в QR-код'
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsQrMode((m) => !m);
              }
            }}
          >
            <canvas ref={canvasRef} className="mf-sakura-canvas" />
          </div>

          <button
            type="button"
            className="mf-sakura-hint-pill"
            onClick={() => setIsQrMode((m) => !m)}
          >
            <Hand size={15} />
            <span>
              {isQrMode ? 'Нажмите, чтобы вернуть дерево' : 'Нажмите на дерево, чтобы увидеть QR-код'}
            </span>
          </button>

          <div className="mf-sakura-url-row">
            <div className="mf-sakura-url-pill">
              <Link2 size={16} />
              <span>{tgUrl}</span>
            </div>
            <a
              href={tgUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mf-sakura-share-btn"
            >
              <Send size={15} />
              <span>Открыть ТГК</span>
            </a>
          </div>

          <div className="mf-sakura-modes" role="group" aria-label="Режим анимации дерева">
            <button
              type="button"
              className={mode === 'spring' ? 'is-active' : ''}
              onClick={() => setMode('spring')}
            >
              <Flower2 size={14} />
              <span>Весна</span>
            </button>
            <button
              type="button"
              className={mode === 'bloom' ? 'is-active' : ''}
              onClick={() => setMode('bloom')}
            >
              <Sparkles size={14} />
              <span>Цветение</span>
            </button>
            <button
              type="button"
              className={mode === 'breeze' ? 'is-active' : ''}
              onClick={() => setMode('breeze')}
            >
              <Wind size={14} />
              <span>Бриз</span>
            </button>
          </div>

          <div className="mf-sakura-dots" role="group" aria-label="Выбор цвета дерева">
            {SAKURA_PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`mf-sakura-dot ${paletteId === p.id ? 'is-active' : ''}`}
                style={{ '--dot-color': p.swatch } as React.CSSProperties}
                onClick={() => setPaletteId(p.id)}
                aria-label={`Цвет дерева: ${p.label}`}
                title={p.label}
              />
            ))}
          </div>

          <div className="mf-sakura-links">
            <a
              href={`https://t.me/${settings.managerPrimaryHandle}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>
                Заказ {settings.managerPrimaryLabel} · @{settings.managerPrimaryHandle}
              </span>
              <ArrowUpRight size={14} />
            </a>
            <a
              href={`https://t.me/${settings.managerSecondaryHandle}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span>
                Заказ {settings.managerSecondaryLabel} · @{settings.managerSecondaryHandle}
              </span>
              <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
