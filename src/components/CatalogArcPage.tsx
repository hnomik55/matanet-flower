import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, Pause, Pencil, Play, Plus } from 'lucide-react';
import type { Bouquet } from '../types/bouquet';
import { formatRub } from './HeroPage';

interface CatalogArcPageProps {
  bouquets: Bouquet[];
  cartCount: number;
  isOwner: boolean;
  onAddToCart: (bouquet: Bouquet, sourceEl?: HTMLElement | null) => void;
  onGoToOrder: () => void;
  onEditBouquet: (id: string) => void;
}

const ARC_SLOTS = [
  { dx: 0, dy: 0, scale: 1.0, rz: 0, ry: 0, z: 0 },
  { dx: 355, dy: 28, scale: 0.83, rz: 4.5, ry: 16, z: -42 },
  { dx: 655, dy: 64, scale: 0.75, rz: 8.5, ry: 26, z: -90 },
  { dx: 925, dy: 108, scale: 0.68, rz: 12.5, ry: 34, z: -138 },
  { dx: 1170, dy: 158, scale: 0.62, rz: 15.5, ry: 40, z: -190 },
];

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

function sampleArc(k: number, scaleFactor: number) {
  const sign = k < 0 ? -1 : 1;
  const ak = Math.min(Math.abs(k), 4);
  const lo = Math.floor(ak);
  const hi = Math.min(lo + 1, 4);
  const t = ak - lo;
  const a = ARC_SLOTS[lo];
  const b = ARC_SLOTS[hi];
  const lerp = (x: number, y: number) => x + (y - x) * t;
  const opacity = ak <= 3.1 ? 1 : Math.max(0, 1 - (ak - 3.1) / 0.85);
  return {
    dx: sign * lerp(a.dx, b.dx) * scaleFactor,
    dy: lerp(a.dy, b.dy) * scaleFactor,
    scale: lerp(a.scale, b.scale),
    rz: sign * lerp(a.rz, b.rz),
    ry: sign * lerp(a.ry, b.ry),
    z: lerp(a.z, b.z) * scaleFactor,
    opacity,
  };
}

function glideEase(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3.2);
}

export const CatalogArcPage: React.FC<CatalogArcPageProps> = ({
  bouquets,
  cartCount,
  isOwner,
  onAddToCart,
  onGoToOrder,
  onEditBouquet,
}) => {
  const count = bouquets.length;
  const [target, setTarget] = useState(0);
  const [baseSlot, setBaseSlot] = useState(0);
  const [spinDir, setSpinDir] = useState<1 | -1>(1);
  const [pokeKey, setPokeKey] = useState(0);
  const [autoplay, setAutoplay] = useState(() =>
    typeof window !== 'undefined'
      ? !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : true
  );
  const [bgColor, setBgColor] = useState(bouquets[0]?.accentColor || '#a799cb');
  const [titleKey, setTitleKey] = useState(0);
  const [viewportW, setViewportW] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );

  const stageRef = useRef<HTMLElement | null>(null);
  const revealRef = useRef<HTMLDivElement | null>(null);
  const ringsRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const posRef = useRef(0);
  const prevPosRef = useRef(0);
  const baseSlotRef = useRef(0);
  const leanRef = useRef(0);
  const ringAngleRef = useRef(0);
  const targetRef = useRef(0);
  const scaleFactorRef = useRef(1);
  const tweenRef = useRef<{
    from: number;
    to: number;
    start: number;
    duration: number;
  } | null>(null);
  const dragRef = useRef<{
    active: boolean;
    dragging: boolean;
    startX: number;
    pos0: number;
    lastX: number;
    lastT: number;
    vel: number;
    pointerId: number;
  } | null>(null);
  const lastInteractRef = useRef(Date.now());
  const revealAnimRef = useRef<Animation | null>(null);
  const inViewRef = useRef(false);

  const activeIdx = count > 0 ? mod(target, count) : 0;
  const activeBouquet = bouquets[activeIdx];

  const scaleFactor = useMemo(() => {
    if (viewportW < 480) return Math.max(0.56, viewportW / 680);
    if (viewportW < 860) return Math.max(0.62, viewportW / 920);
    if (viewportW < 1100) return viewportW / 1220;
    return Math.min(1.02, viewportW / 1420);
  }, [viewportW]);
  scaleFactorRef.current = scaleFactor;

  useEffect(() => {
    const onResize = () => setViewportW(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = Boolean(entries[0]?.isIntersecting);
      },
      { threshold: 0.1 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const triggerColorReveal = useCallback((nextColor: string) => {
    const el = revealRef.current;
    const stage = stageRef.current;
    if (!el || !stage) {
      setBgColor(nextColor);
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setBgColor(nextColor);
      return;
    }

    if (revealAnimRef.current) {
      revealAnimRef.current.cancel();
      revealAnimRef.current = null;
    }

    const rect = stage.getBoundingClientRect();
    const diameter = Math.hypot(rect.width, rect.height) * 2.2;
    el.style.width = `${diameter}px`;
    el.style.height = `${diameter}px`;
    el.style.backgroundColor = nextColor;
    el.style.opacity = '1';

    const anim = el.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.01)' },
        { transform: 'translate(-50%, -50%) scale(1)' },
      ],
      { duration: 480, easing: 'cubic-bezier(0.22, 0.8, 0.24, 1)', fill: 'forwards' }
    );
    revealAnimRef.current = anim;
    anim.onfinish = () => {
      setBgColor(nextColor);
      el.style.opacity = '0';
      revealAnimRef.current = null;
    };
  }, []);

  const goTo = useCallback(
    (nextTarget: number) => {
      if (count === 0) return;
      const dir: 1 | -1 = nextTarget >= targetRef.current ? 1 : -1;
      const dist = Math.abs(nextTarget - posRef.current);
      const duration = Math.max(400, 640 + Math.max(0, dist - 1) * 140);
      tweenRef.current = {
        from: posRef.current,
        to: nextTarget,
        start: performance.now(),
        duration,
      };
      const prevMod = mod(targetRef.current, count);
      const nextMod = mod(nextTarget, count);
      targetRef.current = nextTarget;
      ringAngleRef.current += dir * 22;
      setTarget(nextTarget);
      setSpinDir(dir);
      lastInteractRef.current = Date.now();

      if (prevMod !== nextMod) {
        setTitleKey((k) => k + 1);
        const nextColor = bouquets[nextMod]?.accentColor || '#a799cb';
        setTimeout(() => triggerColorReveal(nextColor), 75);
      }
    },
    [bouquets, count, triggerColorReveal]
  );

  useEffect(() => {
    if (activeBouquet?.accentColor) {
      setBgColor(activeBouquet.accentColor);
    }
  }, [count]);

  // Direct DOM transform loop (ZERO React re-renders per frame!)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let prev = performance.now();

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!inViewRef.current && !tweenRef.current && !dragRef.current?.dragging) {
        prev = now;
        return;
      }

      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;

      const tw = tweenRef.current;
      if (tw) {
        const t = Math.min(1, (now - tw.start) / tw.duration);
        posRef.current = tw.from + (tw.to - tw.from) * glideEase(t);
        if (t >= 1) tweenRef.current = null;
      }

      // Only trigger React slot pool shift when crossing an integer boundary
      const nextBase = Math.round(posRef.current);
      if (nextBase !== baseSlotRef.current) {
        baseSlotRef.current = nextBase;
        setBaseSlot(nextBase);
      }

      const deltaPos = posRef.current - prevPosRef.current;
      prevPosRef.current = posRef.current;
      const instVel = dt > 0 ? deltaPos / dt : 0;
      const targetLean = reduced ? 0 : Math.max(-1, Math.min(1, instVel * 0.24));
      leanRef.current += (targetLean - leanRef.current) * Math.min(1, dt * 11);

      const tSec = reduced ? 0 : now / 1000;
      const sf = scaleFactorRef.current;
      const lean = leanRef.current;

      // Update each visible card's transform directly on the DOM node
      cardRefs.current.forEach((el, slotIndex) => {
        const k = slotIndex - posRef.current;
        const st = sampleArc(k, sf);
        const floatWave = reduced ? 0 : Math.sin(tSec * 1.45 + slotIndex * 1.37);
        const floatY = -((0.5 * floatWave + 0.5) * 9);
        const floatRz = floatWave * 0.65;
        const leanRy = -lean * 22;
        const leanRz = -lean * 6.5;

        el.style.zIndex = String(20 - Math.round(Math.abs(k) * 4));
        el.style.opacity = st.opacity.toFixed(3);
        el.style.transform = `translate3d(${st.dx.toFixed(1)}px, ${(st.dy + floatY).toFixed(1)}px, ${st.z.toFixed(1)}px) scale(${st.scale.toFixed(3)}) rotateZ(${(st.rz + floatRz + leanRz).toFixed(2)}deg) rotateY(${(st.ry + leanRy).toFixed(2)}deg)`;
      });

      if (ringsRef.current) {
        const pulse = 1 + Math.min(0.06, Math.abs(lean) * 0.08);
        ringsRef.current.style.transform = `translate(-50%, -50%) rotate(${ringAngleRef.current}deg) scale(${pulse.toFixed(3)})`;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    if (!autoplay || count <= 1) return;
    const id = window.setInterval(() => {
      if (!inViewRef.current || dragRef.current?.active || document.hidden) return;
      if (Date.now() - lastInteractRef.current < 3400) return;
      goTo(targetRef.current + 1);
    }, 600);
    return () => window.clearInterval(id);
  }, [autoplay, count, goTo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!inViewRef.current) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') goTo(targetRef.current + 1);
      if (e.key === 'ArrowLeft') goTo(targetRef.current - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goTo]);

  const slotPx = 355 * scaleFactor;

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || count <= 1) return;
    if ((e.target as HTMLElement).closest('button, a')) return;
    dragRef.current = {
      active: true,
      dragging: false,
      startX: e.clientX,
      pos0: posRef.current,
      lastX: e.clientX,
      lastT: performance.now(),
      vel: 0,
      pointerId: e.pointerId,
    };
    lastInteractRef.current = Date.now();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || !d.active) return;
    const dx = e.clientX - d.startX;
    if (!d.dragging && Math.abs(dx) > 6) {
      d.dragging = true;
      tweenRef.current = null;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (d.dragging) {
      const now = performance.now();
      const dt = Math.max(8, now - d.lastT);
      const instantVel = -(e.clientX - d.lastX) / slotPx / dt;
      d.vel = d.vel * 0.6 + instantVel * 0.4;
      d.lastX = e.clientX;
      d.lastT = now;

      posRef.current = d.pos0 - dx / slotPx;
      lastInteractRef.current = Date.now();
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current;
    if (!d || !d.active) return;
    dragRef.current = null;
    if (d.dragging) {
      try {
        e.currentTarget.releasePointerCapture(d.pointerId);
      } catch {
        // ignore
      }
      const flick = Math.max(-2, Math.min(2, d.vel * 220));
      const snapped = Math.round(posRef.current + flick);
      goTo(snapped);
    }
  };

  const visibleSlots = useMemo(() => {
    if (count === 0) return [];
    const list: { slotIndex: number; bouquet: Bouquet }[] = [];
    for (let j = baseSlot - 4; j <= baseSlot + 4; j++) {
      const b = bouquets[mod(j, count)];
      if (b) list.push({ slotIndex: j, bouquet: b });
    }
    return list;
  }, [bouquets, count, baseSlot]);

  if (count === 0) {
    return (
      <section id="bouquets" className="mf-arc-stage" style={{ backgroundColor: bgColor }}>
        <div className="mf-container mf-hero__empty">
          <h2>Каталог пока пуст</h2>
          <p>Добавьте букеты через панель владельца.</p>
        </div>
      </section>
    );
  }

  const counterStr = String(activeIdx + 1).padStart(2, '0');
  const titleWords = activeBouquet.title.toUpperCase().split(' ');

  return (
    <section
      id="bouquets"
      ref={stageRef}
      className="mf-arc-stage"
      style={{ backgroundColor: bgColor }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      aria-label="Интерактивная дуга всех букетов"
    >
      <div ref={revealRef} className="mf-arc-reveal" aria-hidden="true" />
      <div ref={ringsRef} className="mf-arc-rings" aria-hidden="true" />

      <div
        key={`cnt-${titleKey}`}
        className={`mf-arc-counter ${spinDir > 0 ? 'is-fwd' : 'is-back'}`}
        aria-hidden="true"
      >
        {counterStr}
      </div>

      <button
        type="button"
        className="mf-arc-autoplay"
        aria-pressed={autoplay}
        onClick={() => {
          setAutoplay((a) => !a);
          lastInteractRef.current = Date.now();
        }}
      >
        <span className="mf-arc-autoplay__ring">
          {autoplay ? <Pause size={12} /> : <Play size={12} />}
        </span>
        <span>AUTOPLAY</span>
      </button>

      <div className="mf-arc-track">
        {visibleSlots.map(({ slotIndex, bouquet }) => {
          const isCenter = slotIndex === target;
          const initial = sampleArc(slotIndex - posRef.current, scaleFactor);
          return (
            <div
              key={slotIndex}
              ref={(node) => {
                if (node) cardRefs.current.set(slotIndex, node);
                else cardRefs.current.delete(slotIndex);
              }}
              className={`mf-arc-card ${isCenter ? 'is-center' : ''}`}
              style={{
                zIndex: 20 - Math.round(Math.abs(slotIndex - posRef.current) * 4),
                opacity: initial.opacity,
                transform: `translate3d(${initial.dx.toFixed(1)}px, ${initial.dy.toFixed(1)}px, ${initial.z.toFixed(1)}px) scale(${initial.scale.toFixed(3)}) rotateZ(${initial.rz.toFixed(2)}deg) rotateY(${initial.ry.toFixed(2)}deg)`,
              }}
              onClick={() => {
                if (dragRef.current?.dragging) return;
                if (slotIndex !== targetRef.current) {
                  goTo(slotIndex);
                } else {
                  setPokeKey((p) => p + 1);
                }
              }}
              role="button"
              tabIndex={isCenter ? 0 : -1}
              aria-label={`${bouquet.title} — ${formatRub(bouquet.price)}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  if (slotIndex !== targetRef.current) goTo(slotIndex);
                }
              }}
            >
              <div
                key={isCenter ? `frame-${pokeKey}` : 'frame'}
                className={`mf-arc-card__frame ${isCenter && pokeKey > 0 ? 'is-poked' : ''}`}
              >
                <img
                  src={bouquet.image}
                  alt={bouquet.title}
                  draggable={false}
                  className="mf-arc-card__img"
                />
                <div className="mf-arc-card__gloss" aria-hidden="true" />
                <div className="mf-arc-card__price-pill">{formatRub(bouquet.price)}</div>
              </div>
              <div className="mf-arc-card__shadow" aria-hidden="true" />
            </div>
          );
        })}
      </div>

      <div className="mf-arc-arrows">
        <button
          type="button"
          className="mf-arc-arrow-btn"
          onClick={() => goTo(targetRef.current - 1)}
          aria-label="Предыдущий букет"
        >
          <ArrowLeft size={20} />
        </button>
        <button
          type="button"
          className="mf-arc-arrow-btn"
          onClick={() => goTo(targetRef.current + 1)}
          aria-label="Следующий букет"
        >
          <ArrowRight size={20} />
        </button>
      </div>

      <div className="mf-arc-footer">
        <h2
          key={titleKey}
          className={`mf-arc-title ${spinDir > 0 ? 'is-fwd' : 'is-back'}`}
          aria-live="polite"
        >
          {titleWords.map((word, wi) => (
            <span key={`${word}-${wi}`} className="mf-arc-word">
              {word.split('').map((ch, ci) => (
                <span
                  key={`${ch}-${ci}`}
                  className="mf-arc-letter"
                  style={{ animationDelay: `${(wi * 5 + ci) * 20}ms` }}
                >
                  {ch}
                </span>
              ))}
            </span>
          ))}
        </h2>

        <div className="mf-arc-meta">
          <span className="mf-arc-meta__price">{formatRub(activeBouquet.price)}</span>
          <span className="mf-arc-meta__comp">{activeBouquet.subtitle}</span>
          <button
            type="button"
            className="mf-arc-meta__add"
            onClick={(e) => onAddToCart(activeBouquet, e.currentTarget)}
          >
            <Plus size={16} />
            <span>В корзину</span>
          </button>
          {isOwner && (
            <button
              type="button"
              className="mf-arc-meta__edit"
              onClick={() => onEditBouquet(activeBouquet.id)}
            >
              <Pencil size={14} />
              <span>Заменить</span>
            </button>
          )}
          {cartCount > 0 && (
            <button type="button" className="mf-arc-meta__order" onClick={onGoToOrder}>
              <span>К оформлению</span>
              <ArrowDown size={15} />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
