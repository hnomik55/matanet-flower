import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

const VERTEX_SHADER = `
  uniform float uTime;
  uniform float uScroll;
  uniform vec2 uCursor;
  uniform float uCursorActive;
  uniform float uPixelRatio;
  uniform float uBoundsX;
  uniform float uBoundsY;

  attribute float aScale;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vRot;
  varying float vAlpha;

  void main() {
    vec3 pos = position;

    // Gentle continuous fall with seamless vertical wrap
    float totalH = uBoundsY * 2.0;
    float fall = mod(pos.y - uTime * aSpeed + uBoundsY, totalH) - uBoundsY;
    pos.y = fall;

    // Soft organic breeze sway in X and Z
    pos.x += sin(uTime * (0.55 + aSpeed * 0.25) + aPhase) * 0.65;
    pos.z += cos(uTime * 0.45 + aPhase * 1.3) * 0.35;

    // Subtle scroll-linked horizontal drift (LITHO-inspired depth parallax)
    pos.x += sin(uScroll * 3.14159 + aPhase) * 0.45;
    pos.x = mod(pos.x + uBoundsX, uBoundsX * 2.0) - uBoundsX;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);

    // GPU cursor radial repulsion + swell (LITHO technique)
    vec2 diff = worldPos.xy - uCursor;
    float dist = length(diff);
    float near = (1.0 - smoothstep(0.0, 3.6, dist)) * uCursorActive;
    vec2 pushDir = dist > 0.001 ? normalize(diff) : vec2(1.0, 0.0);
    worldPos.xy += pushDir * near * (1.85 + aScale * 0.85);
    worldPos.z += near * 0.9;

    vec4 mvPos = viewMatrix * worldPos;
    gl_Position = projectionMatrix * mvPos;

    // Small crisp petals that subtly swell when pushed by cursor
    float shimmer = 0.92 + 0.08 * sin(uTime * 3.2 + aPhase * 4.0);
    float baseSize = (7.5 + aScale * 8.5) * shimmer * uPixelRatio;
    gl_PointSize = baseSize + near * 9.0 * uPixelRatio;

    vColor = aColor;
    vRot = aPhase + uTime * (0.7 + aScale * 0.6) + near * 2.8 * sign(pushDir.x);

    // Depth-based soft opacity so distant petals feel airy
    float depthFade = smoothstep(-5.0, 2.5, pos.z);
    vAlpha = (0.38 + depthFade * 0.46) * (0.85 + near * 0.25);
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vRot;
  varying float vAlpha;

  void main() {
    // Rotate UV around center to form a delicate miniature petal / leaf
    vec2 uv = gl_PointCoord - 0.5;
    float c = cos(vRot);
    float s = sin(vRot);
    vec2 p = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);

    // Tapered petal SDF (wider in middle, softly pointed at tips)
    float taper = 1.0 - 0.35 * p.y;
    vec2 q = vec2(p.x / (0.24 * taper), p.y / 0.44);
    float d = length(q);

    float mask = 1.0 - smoothstep(0.76, 1.0, d);
    if (mask < 0.02) discard;

    // Subtle glossy center vein highlight
    float sheen = (1.0 - smoothstep(0.0, 0.55, d)) * 0.18;
    vec3 col = vColor + vec3(sheen);

    gl_FragColor = vec4(col, mask * vAlpha);
  }
`;

const FLORAL_COLORS = [
  new THREE.Color('#f095b3'), // sakura blush
  new THREE.Color('#e66d8e'), // rose petal
  new THREE.Color('#c9463d'), // MATANET poppy accent
  new THREE.Color('#f7cad8'), // pale pink
  new THREE.Color('#d8b4e2'), // soft lavender
  new THREE.Color('#7ca37f'), // botanical sage leaf
];

export const InteractivePetalsOverlay: React.FC<{ active: boolean }> = ({ active }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 40);
    camera.position.set(0, 0, 12);

    const isMobile = window.innerWidth <= 768;
    const COUNT = isMobile ? 220 : 480;

    const boundsY = 6.8;
    const getBoundsX = () => boundsY * (window.innerWidth / Math.max(1, window.innerHeight)) * 1.15;
    let boundsX = getBoundsX();

    const positions = new Float32Array(COUNT * 3);
    const scales = new Float32Array(COUNT);
    const phases = new Float32Array(COUNT);
    const speeds = new Float32Array(COUNT);
    const colors = new Float32Array(COUNT * 3);

    for (let i = 0; i < COUNT; i++) {
      positions[i * 3] = (Math.random() * 2 - 1) * boundsX;
      positions[i * 3 + 1] = (Math.random() * 2 - 1) * boundsY;
      positions[i * 3 + 2] = (Math.random() * 2 - 1) * 4.0;

      scales[i] = Math.random();
      phases[i] = Math.random() * Math.PI * 2;
      speeds[i] = 0.42 + Math.random() * 0.58;

      const col = FLORAL_COLORS[Math.floor(Math.random() * FLORAL_COLORS.length)];
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    const uniforms = {
      uTime: { value: 0 },
      uScroll: { value: 0 },
      uCursor: { value: new THREE.Vector2(999, 999) },
      uCursorActive: { value: 0 },
      uPixelRatio: { value: dpr },
      uBoundsX: { value: boundsX },
      uBoundsY: { value: boundsY },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    const resize = () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      boundsX = getBoundsX();
      uniforms.uBoundsX.value = boundsX;
    };
    window.addEventListener('resize', resize, { passive: true });
    resize();

    // Smooth pointer tracking projected to z=0 plane (zero raycaster overhead!)
    const targetCursor = new THREE.Vector2(999, 999);
    let cursorTargetActive = 0;

    const projectPointer = (clientX: number, clientY: number) => {
      const nx = (clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = -(clientY / Math.max(1, window.innerHeight)) * 2 + 1;
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
      const halfW = halfH * camera.aspect;
      targetCursor.set(nx * halfW, ny * halfH);
      cursorTargetActive = 1;
    };

    const onPointerMove = (e: PointerEvent) => projectPointer(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t) projectPointer(t.clientX, t.clientY);
    };
    const onLeave = () => {
      cursorTargetActive = 0;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });

    let prev = performance.now();
    let rafId = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      if (!activeRef.current || document.hidden) {
        prev = now;
        return;
      }

      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;

      uniforms.uTime.value += dt;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      uniforms.uScroll.value = window.scrollY / maxScroll;

      // Exponential frame-rate-independent lerp (just like LITHO!)
      const lerpFactor = Math.min(1, dt * 7);
      uniforms.uCursor.value.lerp(targetCursor, lerpFactor);
      uniforms.uCursorActive.value += (cursorTargetActive - uniforms.uCursorActive.value) * lerpFactor;

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('pointerleave', onLeave);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={`mf-petals-canvas ${active ? '' : 'is-hidden'}`}
      aria-hidden="true"
    />
  );
};
