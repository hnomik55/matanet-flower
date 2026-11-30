import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import QRCode from 'qrcode';
import { ArrowUpRight, Send } from 'lucide-react';

const HEAD_GLB =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261018_172206_0181329a-86e2-41c9-8ab8-c496f29aaa53.glb';
const ARM_GLB =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261018_172137_cd6086ec-07ef-44dc-bd15-95a450ddaa8c.glb';

const TG_CHANNEL_URL = 'https://t.me/matanetflower';

function radialTexture(stops: [number, string][], size = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRimMaterial(colorHex: number, power: number, strength: number): THREE.ShaderMaterial {
  const col = new THREE.Color(colorHex);
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: col },
      uPower: { value: power },
      uStrength: { value: strength },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uPower;
      uniform float uStrength;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float f = pow(1.0 - max(dot(normalize(vNormalView), normalize(vViewDir)), 0.0), uPower);
        gl_FragColor = vec4(uColor * f * uStrength, f);
      }
    `,
  });
}

function buildWrappedVisorGeo(w: number, h: number, corner: number, centreY: number, radius: number) {
  const hw = w / 2;
  const hh = h / 2;
  const r = Math.min(corner, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, centreY - hh);
  shape.lineTo(hw - r, centreY - hh);
  shape.quadraticCurveTo(hw, centreY - hh, hw, centreY - hh + r);
  shape.lineTo(hw, centreY + hh - r);
  shape.quadraticCurveTo(hw, centreY + hh, hw - r, centreY + hh);
  shape.lineTo(-hw + r, centreY + hh);
  shape.quadraticCurveTo(-hw, centreY + hh, -hw, centreY + hh - r);
  shape.lineTo(-hw, centreY - hh + r);
  shape.quadraticCurveTo(-hw, centreY - hh, -hw + r, centreY - hh);

  let geo = new THREE.ShapeGeometry(shape, 36).toNonIndexed();

  // 2 rounds of midpoint subdivision for smooth sphere wrapping
  for (let pass = 0; pass < 2; pass++) {
    const pos = geo.attributes.position;
    const next: number[] = [];
    for (let i = 0; i < pos.count; i += 3) {
      const ax = pos.getX(i), ay = pos.getY(i);
      const bx = pos.getX(i + 1), by = pos.getY(i + 1);
      const cx = pos.getX(i + 2), cy = pos.getY(i + 2);
      const abx = (ax + bx) / 2, aby = (ay + by) / 2;
      const bcx = (bx + cx) / 2, bcy = (by + cy) / 2;
      const cax = (cx + ax) / 2, cay = (cy + ay) / 2;
      next.push(
        ax, ay, 0, abx, aby, 0, cax, cay, 0,
        abx, aby, 0, bx, by, 0, bcx, bcy, 0,
        cax, cay, 0, bcx, bcy, 0, cx, cy, 0,
        abx, aby, 0, bcx, bcy, 0, cax, cay, 0
      );
    }
    const g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.Float32BufferAttribute(next, 3));
    geo.dispose();
    geo = g2;
  }

  const pos = geo.attributes.position;
  const norms = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const zSq = Math.max(0.01, radius * radius - x * x - y * y);
    const z = Math.sqrt(zSq);
    pos.setXYZ(i, x, y, z);
    v.set(x, y, z).normalize();
    norms[i * 3] = v.x;
    norms[i * 3 + 1] = v.y;
    norms[i * 3 + 2] = v.z;
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(norms, 3));
  return geo;
}

export const TelegramQrPage: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [loaded, setLoaded] = useState(false);

  // Generate crisp QR code for https://t.me/matanetflower
  useEffect(() => {
    QRCode.toDataURL(TG_CHANNEL_URL, {
      width: 240,
      margin: 2,
      color: { dark: '#111018', light: '#ffffff' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, []);

  // Three.js interactive 3D mascot scene (from second prompt)
  useEffect(() => {
    const heroEl = sectionRef.current;
    const canvas = canvasRef.current;
    if (!heroEl || !canvas) return;

    let disposed = false;
    let rafId = 0;
    let inView = true;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b0b11');

    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

    const glowTex = radialTexture([
      [0, 'rgba(160,120,255,1)'],
      [0.25, 'rgba(124,77,255,.55)'],
      [0.6, 'rgba(90,50,230,.12)'],
      [1, 'rgba(60,30,200,0)'],
    ]);

    // Dark studio environment with softbox spheres
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#030305');
    const softboxes: { color: number; intensity: number; scale: [number, number, number]; pos: [number, number, number] }[] = [
      { color: 0xffffff, intensity: 3.2, scale: [5, 3.2, 0.3], pos: [-3, 4.5, 4] },
      { color: 0xffffff, intensity: 1.1, scale: [1.2, 6, 0.3], pos: [6, 0.5, 2] },
      { color: 0xffffff, intensity: 0.8, scale: [3, 1, 0.3], pos: [1.5, 5, -1] },
      { color: 0x7c4dff, intensity: 1.0, scale: [4, 5, 0.3], pos: [-5, 0, -4] },
      { color: 0x7c4dff, intensity: 1.0, scale: [4, 5, 0.3], pos: [5, 0, -4] },
      { color: 0x5b30ff, intensity: 0.35, scale: [6, 3, 0.3], pos: [0, -5, 1] },
    ];
    const sbGeo = new THREE.SphereGeometry(0.5, 24, 14);
    for (const sb of softboxes) {
      const col = new THREE.Color(sb.color).multiplyScalar(sb.intensity);
      const m = new THREE.Mesh(sbGeo, new THREE.MeshBasicMaterial({ color: col }));
      m.scale.set(...sb.scale);
      m.position.set(...sb.pos);
      m.lookAt(0, 0, 0);
      envScene.add(m);
    }
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(envScene, 0.02).texture;
    scene.environmentIntensity = 1.0;

    scene.add(new THREE.HemisphereLight(0xdcd8f0, 0x1a0f3a, 2.3));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.55);
    dirLight.position.set(-3, 4, 5);
    scene.add(dirLight);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.4, 0.92);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    const robot = new THREE.Group();
    const body = new THREE.Group();
    const head = new THREE.Group();
    body.add(head);
    robot.add(body);
    scene.add(robot);

    // Background haze + floor glow
    const haze = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x7a55ff,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        depthWrite: false,
      })
    );
    haze.scale.set(7.5, 7.5, 1);
    haze.position.set(0, 0.1, -3);
    scene.add(haze);

    const floorGlowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0x8f6bff,
      opacity: 0.95,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), floorGlowMat);
    floorGlow.position.set(0, -2.05, -0.6);
    floorGlow.scale.set(3.4, 0.42, 1);
    scene.add(floorGlow);

    const pupilWraps: THREE.Group[] = [];
    const eyeGroups: THREE.Group[] = [];
    const antennaGlows: THREE.Sprite[] = [];
    const arms: { group: THREE.Group; restX: number; restY: number; restRz: number; phase: number }[] = [];

    function prepareModel(
      root: THREE.Object3D,
      opts: { glossy: boolean; tint: string; smooth?: boolean; rim: { color: number; power: number; strength: number } }
    ) {
      const meshes: THREE.Mesh[] = [];
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) meshes.push(obj as THREE.Mesh);
      });
      for (const mesh of meshes) {
        if (opts.smooth) {
          const g = mesh.geometry.clone();
          g.deleteAttribute('normal');
          g.deleteAttribute('uv');
          g.deleteAttribute('uv1');
          g.deleteAttribute('tangent');
          g.deleteAttribute('color');
          const merged = mergeVertices(g, 1e-3);
          merged.computeVertexNormals();
          mesh.geometry = merged;
        }
        mesh.material = new THREE.MeshPhysicalMaterial({
          color: opts.tint,
          metalness: opts.glossy ? 0.1 : 0,
          roughness: opts.glossy ? 0.3 : 0.48,
          clearcoat: opts.glossy ? 1.0 : 0.3,
          clearcoatRoughness: opts.glossy ? 0.16 : 0.4,
          envMapIntensity: opts.glossy ? 0.9 : 0.55,
        });
        const shell = new THREE.Mesh(
          mesh.geometry,
          createRimMaterial(opts.rim.color, opts.rim.power, opts.rim.strength)
        );
        shell.renderOrder = 2;
        mesh.add(shell);
      }
    }

    function addEyesAndVisor(R: number) {
      const bezelGeo = buildWrappedVisorGeo(1.86, 1.12, 0.46, -0.07, R * 1.03);
      const bezel = new THREE.Mesh(
        bezelGeo,
        new THREE.MeshPhysicalMaterial({
          color: '#0c0c10',
          roughness: 0.3,
          metalness: 0.3,
          clearcoat: 0.8,
          polygonOffset: true,
          polygonOffsetFactor: -6,
          polygonOffsetUnits: -6,
        })
      );
      bezel.renderOrder = 3;
      head.add(bezel);

      const glassGeo = buildWrappedVisorGeo(1.74, 1.0, 0.4, -0.07, R * 1.036);
      const glass = new THREE.Mesh(
        glassGeo,
        new THREE.MeshPhysicalMaterial({
          color: '#000000',
          roughness: 0.12,
          clearcoat: 1,
          clearcoatRoughness: 0.1,
          envMapIntensity: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -8,
          polygonOffsetUnits: -8,
        })
      );
      glass.renderOrder = 4;
      head.add(glass);

      const irisTex = radialTexture([
        [0, '#d7c9ff'],
        [0.45, '#a07bff'],
        [0.8, '#7646f2'],
        [1, '#5c2fe0'],
      ]);

      for (const side of [-1, 1]) {
        const ex = side * 0.43;
        const ey = -0.08;
        const ez = Math.sqrt(Math.max(0.1, (R * 1.055) ** 2 - ex * ex - ey * ey));
        const eyeGroup = new THREE.Group();
        eyeGroup.position.set(ex, ey, ez);
        eyeGroup.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 0, 1),
          new THREE.Vector3(ex, ey, ez).normalize()
        );

        const halo = new THREE.Mesh(
          new THREE.CircleGeometry(0.42, 32),
          new THREE.MeshBasicMaterial({
            map: glowTex,
            color: 0x8a5cff,
            opacity: 0.24,
            transparent: true,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
            depthWrite: false,
            depthTest: false,
          })
        );
        halo.position.z = -0.004;
        halo.renderOrder = 9;
        eyeGroup.add(halo);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.168, 0.212, 48),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(1.1, 0.88, 2.0),
            toneMapped: false,
            depthWrite: false,
            depthTest: false,
          })
        );
        ring.renderOrder = 10;
        eyeGroup.add(ring);

        const iris = new THREE.Mesh(
          new THREE.CircleGeometry(0.17, 48),
          new THREE.MeshBasicMaterial({
            map: irisTex,
            color: new THREE.Color(1.0, 0.95, 1.15),
            toneMapped: false,
            depthWrite: false,
            depthTest: false,
          })
        );
        iris.position.z = 0.001;
        iris.renderOrder = 10;
        eyeGroup.add(iris);

        const pupilWrap = new THREE.Group();
        const pupil = new THREE.Mesh(
          new THREE.CircleGeometry(0.083, 32),
          new THREE.MeshBasicMaterial({
            color: '#07040f',
            toneMapped: false,
            depthWrite: false,
            depthTest: false,
          })
        );
        pupil.position.z = 0.003;
        pupil.renderOrder = 10;
        pupilWrap.add(pupil);

        const glint = new THREE.Mesh(
          new THREE.CircleGeometry(0.022, 24),
          new THREE.MeshBasicMaterial({
            color: '#ffffff',
            toneMapped: false,
            depthWrite: false,
            depthTest: false,
          })
        );
        glint.position.set(0.032, 0.034, 0.005);
        glint.renderOrder = 10;
        pupilWrap.add(glint);

        eyeGroup.add(pupilWrap);
        head.add(eyeGroup);
        eyeGroups.push(eyeGroup);
        pupilWraps.push(pupilWrap);
      }
    }

    function addAntennaBalls(positions: THREE.Vector3[]) {
      const ballMat = new THREE.MeshPhysicalMaterial({
        color: '#8b62ff',
        emissive: '#6a3dff',
        emissiveIntensity: 1.5,
        roughness: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.14,
      });
      for (const p of positions) {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.118, 24, 16), ballMat);
        ball.position.copy(p);
        head.add(ball);
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: 0x9a6bff,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sprite.scale.set(0.5, 0.5, 1);
        sprite.position.copy(p);
        head.add(sprite);
        antennaGlows.push(sprite);
      }
    }

    function buildFallbackHead() {
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(1, 48, 36),
        new THREE.MeshPhysicalMaterial({
          color: '#2c2c35',
          roughness: 0.26,
          metalness: 0.1,
          clearcoat: 1,
          clearcoatRoughness: 0.16,
          envMapIntensity: 0.9,
        })
      );
      sphere.add(new THREE.Mesh(sphere.geometry, createRimMaterial(0x8a5cff, 4.5, 0.32)));
      head.add(sphere);

      const earMat = new THREE.MeshPhysicalMaterial({ color: '#1d1d24', roughness: 0.35, clearcoat: 0.6 });
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 32), earMat);
        ear.rotation.z = Math.PI / 2;
        ear.position.set(side * 1.0, 0.02, 0);
        head.add(ear);

        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.52, 16), earMat);
        rod.position.set(side * 0.42, 1.12, -0.04);
        rod.rotation.z = -side * 0.34;
        head.add(rod);
      }
      addEyesAndVisor(1.0);
      addAntennaBalls([new THREE.Vector3(-0.52, 1.38, -0.04), new THREE.Vector3(0.52, 1.38, -0.04)]);
    }

    function buildFallbackArms() {
      const specs = [
        { x: -1.32, y: -0.72, z: 0.15, rz: -0.62, phase: 0 },
        { x: 1.32, y: -0.72, z: 0.15, rz: 0.62, phase: Math.PI * 0.85 },
      ];
      for (const sp of specs) {
        const g = new THREE.Group();
        const cap = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.22, 0.42, 12, 24),
          new THREE.MeshPhysicalMaterial({
            color: '#1b1b21',
            roughness: 0.48,
            clearcoat: 0.3,
            clearcoatRoughness: 0.4,
          })
        );
        cap.add(new THREE.Mesh(cap.geometry, createRimMaterial(0x8a5cff, 2.6, 1.05)));
        g.add(cap);
        g.position.set(sp.x, sp.y, sp.z);
        g.rotation.z = sp.rz;
        body.add(g);
        arms.push({ group: g, restX: sp.x, restY: sp.y, restRz: sp.rz, phase: sp.phase });
      }
    }

    // Load GLBs with clean fallback
    let modelReady = false;
    let intro = 0;

    const loader = new GLTFLoader();
    Promise.allSettled([loader.loadAsync(HEAD_GLB), loader.loadAsync(ARM_GLB)]).then(
      ([headRes, armRes]) => {
        if (disposed) return;

        if (headRes.status === 'fulfilled') {
          const root = headRes.value.scene;
          const box = new THREE.Box3().setFromObject(root);
          const size = box.getSize(new THREE.Vector3());
          const scale = 2 / Math.max(0.01, size.z);
          root.scale.setScalar(scale);
          root.updateMatrixWorld(true);
          const box2 = new THREE.Box3().setFromObject(root);
          const centre = box2.getCenter(new THREE.Vector3());
          root.position.set(-centre.x, -(box2.min.y + 1), -centre.z);
          prepareModel(root, {
            glossy: true,
            tint: '#4a4a56',
            rim: { color: 0x8a5cff, power: 4.5, strength: 0.32 },
          });
          head.add(root);
          head.updateMatrixWorld(true);

          const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 5), new THREE.Vector3(0, 0, -1));
          const hits = ray.intersectObject(root, true);
          const R = hits.length > 0 ? Math.max(0.85, Math.min(1.1, hits[0].point.length())) : 1.0;

          addEyesAndVisor(R);
          addAntennaBalls([
            new THREE.Vector3(-0.46, 1.28, -0.04),
            new THREE.Vector3(0.46, 1.28, -0.04),
          ]);
        } else {
          buildFallbackHead();
        }

        if (armRes.status === 'fulfilled') {
          const tpl = armRes.value.scene;
          prepareModel(tpl, {
            glossy: false,
            smooth: true,
            tint: '#1d1d23',
            rim: { color: 0x8a5cff, power: 2.6, strength: 1.05 },
          });
          const copies = [tpl, tpl.clone(true)];
          const specs = [
            { x: -1.32, y: -0.72, z: 0.15, rz: -0.62, phase: 0 },
            { x: 1.32, y: -0.72, z: 0.15, rz: 0.62, phase: Math.PI * 0.85 },
          ];
          copies.forEach((copy, i) => {
            const box = new THREE.Box3().setFromObject(copy);
            const size = box.getSize(new THREE.Vector3());
            const sc = 0.78 / Math.max(0.01, size.y);
            copy.scale.setScalar(sc);
            copy.updateMatrixWorld(true);
            const box2 = new THREE.Box3().setFromObject(copy);
            const c2 = box2.getCenter(new THREE.Vector3());
            copy.position.sub(c2);
            const g = new THREE.Group();
            g.add(copy);
            const sp = specs[i];
            g.position.set(sp.x, sp.y, sp.z);
            g.rotation.z = sp.rz;
            body.add(g);
            arms.push({ group: g, restX: sp.x, restY: sp.y, restRz: sp.rz, phase: sp.phase });
          });
        } else {
          buildFallbackArms();
        }

        robot.scale.setScalar(0.001);
        intro = 0;
        modelReady = true;
        setLoaded(true);
      }
    );

    // Layout & anchor
    let anchor = { x: 600, y: 400 };
    let W = 1200;
    let H = 800;

    const layout = () => {
      const rect = heroEl.getBoundingClientRect();
      W = Math.max(320, rect.width);
      H = Math.max(480, rect.height);
      const isMobile = W <= 860;
      renderer.setSize(W, H, false);
      composer.setSize(W, H);
      bloomPass.setSize(W, H);
      camera.aspect = W / H;

      const robotPx = isMobile ? Math.min(H * 0.34, W * 0.68, 300) : Math.min(H * 0.62, W * 0.38, 600);
      anchor = isMobile ? { x: W / 2, y: Math.max(170, H * 0.25) } : { x: W * 0.72, y: H * 0.52 };

      const fovRad = THREE.MathUtils.degToRad(camera.fov);
      camera.position.z = (3.4 * H) / (robotPx * 2 * Math.tan(fovRad / 2));
      camera.setViewOffset(W, H, W / 2 - anchor.x, H / 2 - anchor.y, W, H);
      camera.updateProjectionMatrix();
    };

    const ro = new ResizeObserver(layout);
    ro.observe(heroEl);
    layout();

    // Pointer tracking
    const targetLook = { x: 0, y: 0 };
    const look = { x: 0, y: 0 };
    let lastMove = performance.now();

    const onPointer = (e: PointerEvent) => {
      const rect = heroEl.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const rx = W <= 860 ? W * 0.5 : Math.max(W * 0.55, 500);
      const ry = W <= 860 ? H * 0.5 : Math.max(H * 0.55, 400);
      targetLook.x = Math.max(-1.2, Math.min(1.2, (px - anchor.x) / rx));
      targetLook.y = Math.max(-1.2, Math.min(1.2, (py - anchor.y) / ry));
      lastMove = performance.now();
    };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(heroEl);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const m = reducedMotion ? 0.25 : 1;

    let prevTime = performance.now();
    let nextBlink = prevTime + 2800;
    let blinkStart = -1;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (!inView) return;

      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      const t = now / 1000;

      if (now - lastMove > 3500) {
        targetLook.x = Math.sin(t * 0.45) * 0.45;
        targetLook.y = Math.sin(t * 0.31 + 1.2) * 0.2;
      }

      const smooth = 1 - Math.pow(0.0025, dt);
      look.x += (targetLook.x - look.x) * smooth;
      look.y += (targetLook.y - look.y) * smooth;

      if (modelReady && intro < 1) {
        intro = Math.min(1, intro + dt * 1.4);
        const k = intro;
        const sc = 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2);
        robot.scale.setScalar(Math.max(0.001, sc));
      }

      const bob = Math.sin(t * 1.6) * 0.09 * m;
      robot.position.y = bob;

      head.rotation.y = look.x * 0.5;
      head.rotation.x = look.y * 0.42;
      head.rotation.z = -look.x * 0.06 + Math.sin(t * 1.1) * 0.015 * m;

      body.rotation.y = look.x * 0.28;
      body.rotation.x = look.y * 0.12;

      for (const arm of arms) {
        const w = Math.sin(t * 2.0 + arm.phase);
        const sign = Math.sign(arm.restX);
        arm.group.position.y = arm.restY + w * 0.13 * m - bob * 0.35;
        arm.group.position.x = arm.restX + sign * look.x * -0.04;
        arm.group.rotation.z = arm.restRz + w * 0.12 * sign * m;
        arm.group.rotation.x = Math.sin(t * 1.3 + arm.phase) * 0.08 * m;
      }

      for (const pw of pupilWraps) {
        pw.position.set(
          Math.max(-0.07, Math.min(0.07, look.x * 0.075)),
          Math.max(-0.06, Math.min(0.06, -look.y * 0.06)),
          0
        );
      }

      // Natural blinking
      if (now >= nextBlink && blinkStart < 0) {
        blinkStart = now;
      }
      if (blinkStart >= 0) {
        const bp = (now - blinkStart) / 320;
        if (bp >= 1) {
          for (const eg of eyeGroups) eg.scale.y = 1;
          blinkStart = -1;
          nextBlink = now + 2500 + Math.random() * 3500;
        } else {
          const sy = bp < 0.5 ? 1 - (bp * 2) * 0.92 : 0.08 + ((bp - 0.5) * 2) * 0.92;
          for (const eg of eyeGroups) eg.scale.y = sy;
        }
      }

      floorGlow.scale.set(3.4 - bob * 3, 0.42 - bob * 0.4, 1);
      floorGlowMat.opacity = 0.7 + (0.09 - bob) * 1.5;
      for (const ag of antennaGlows) {
        ag.material.opacity = 0.7 * (0.85 + Math.sin(t * 1.6) * 0.15) + 0.15;
      }

      composer.render();
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
      ro.disconnect();
      io.disconnect();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <section ref={sectionRef} className="mf-tg-hero">
      <canvas ref={canvasRef} className="mf-tg-canvas" aria-hidden="true" />
      {!loaded && <div className="mf-tg-loader" aria-hidden="true" />}

      <div className="mf-container mf-tg-inner">
        <div className="mf-tg-copy">
          <h1 className="mf-tg-title">
            Telegram-канал
            <br />
            MATANET FLOWER
          </h1>
          <p className="mf-tg-sub">
            Свежие букеты в наличии, ежедневные поставки и быстрый заказ в один клик — 24 часа по
            Москве и Мытищам.
          </p>

          <div className="mf-tg-qr-card">
            <div className="mf-tg-qr-box">
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="QR-код для перехода в Telegram-канал MATANET FLOWER" />
              ) : (
                <div className="mf-tg-qr-placeholder" />
              )}
            </div>
            <div className="mf-tg-qr-info">
              <div className="mf-tg-qr-handle">@matanetflower</div>
              <p>Наведите камеру телефона или перейдите напрямую в канал.</p>
              <a
                href={TG_CHANNEL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="mf-tg-btn"
              >
                <Send size={16} />
                <span>Открыть Telegram</span>
              </a>
            </div>
          </div>

          <div className="mf-tg-contacts">
            <a
              href="https://t.me/matanetflower_moscow2"
              target="_blank"
              rel="noopener noreferrer"
              className="mf-tg-contact-link"
            >
              <span>Заказ Москва и МО · @matanetflower_moscow2</span>
              <ArrowUpRight size={15} />
            </a>
            <a
              href="https://t.me/matanetflower_delivery"
              target="_blank"
              rel="noopener noreferrer"
              className="mf-tg-contact-link"
            >
              <span>Заказ Мытищи · @matanetflower_delivery</span>
              <ArrowUpRight size={15} />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
