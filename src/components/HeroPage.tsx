import React, { useRef, useState } from 'react';
import { ArrowDown, Clock, MapPin, Pencil, Plus, ShieldCheck } from 'lucide-react';
import type { Bouquet, ShopSettings } from '../types/bouquet';

interface HeroPageProps {
  heroBouquets: Bouquet[];
  catalogCount: number;
  settings: ShopSettings;
  isOwner: boolean;
  onAddToCart: (bouquet: Bouquet, sourceEl?: HTMLElement | null) => void;
  onGoToCatalog: () => void;
  onEditBouquet: (id: string) => void;
}

export function formatRub(price: number): string {
  return `${price.toLocaleString('ru-RU')} ₽`;
}

export const HeroPage: React.FC<HeroPageProps> = ({
  heroBouquets,
  catalogCount,
  settings,
  isOwner,
  onAddToCart,
  onGoToCatalog,
  onEditBouquet,
}) => {
  const featured = heroBouquets.slice(0, 3);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);

  const safeIndex = Math.min(selectedIndex, Math.max(0, featured.length - 1));
  const active = featured[safeIndex];

  const handleFrameMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const frame = frameRef.current;
    if (!frame) return;
    const rect = frame.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;

    frame.style.transform = `perspective(1100px) rotateX(${(-ny * 8).toFixed(2)}deg) rotateY(${(nx * 10).toFixed(2)}deg) translateY(-4px)`;
    if (imgRef.current) {
      imgRef.current.style.transform = `scale(1.06) translate3d(${(-nx * 14).toFixed(1)}px, ${(-ny * 14).toFixed(1)}px, 0)`;
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '1';
      sheenRef.current.style.background = `radial-gradient(circle at ${((nx + 0.5) * 100).toFixed(1)}% ${((ny + 0.5) * 100).toFixed(1)}%, rgba(255,255,255,0.28) 0%, transparent 58%)`;
    }
  };

  const handleFrameLeave = () => {
    if (frameRef.current) frameRef.current.style.transform = '';
    if (imgRef.current) imgRef.current.style.transform = '';
    if (sheenRef.current) sheenRef.current.style.opacity = '0';
  };

  if (!active) {
    return (
      <section id="home" className="mf-hero">
        <div className="mf-container mf-hero__empty">
          <h1>MATANET FLOWER</h1>
          <p>Добавьте флагманский букет в панели владельца.</p>
        </div>
      </section>
    );
  }

  return (
    <div id="home" className="mf-home">
      <section className="mf-hero">
        <div className="mf-container mf-hero__grid">
          <div className="mf-hero__copy">
            <p className="mf-hero__geo mf-reveal mf-d1">{settings.geoLine}</p>
            <h1 key={active.id} className="mf-hero__title mf-reveal mf-d2">
              {active.title}
            </h1>
            <p className="mf-hero__subtitle mf-reveal mf-d3">{active.subtitle}</p>

            <div className="mf-hero__price-row mf-reveal mf-d4">
              <span className="mf-hero__price">{formatRub(active.price)}</span>
              <span className="mf-hero__size">{active.size}</span>
            </div>

            <div className="mf-hero__actions mf-reveal mf-d5">
              <button
                type="button"
                className="mf-btn-primary"
                onClick={(e) => onAddToCart(active, e.currentTarget)}
              >
                <Plus size={18} />
                <span>В корзину</span>
              </button>
              <button
                type="button"
                className="mf-btn-secondary"
                onClick={onGoToCatalog}
              >
                <span>Выбрать букет ({catalogCount})</span>
                <ArrowDown size={17} />
              </button>
              {isOwner && (
                <button
                  type="button"
                  className="mf-owner-inline-btn"
                  onClick={() => onEditBouquet(active.id)}
                >
                  <Pencil size={15} />
                  <span>Заменить фото / цену</span>
                </button>
              )}
            </div>

            {featured.length > 1 && (
              <div
                className="mf-hero__switcher mf-reveal mf-d5"
                role="tablist"
                aria-label="Флагманские предложения"
              >
                {featured.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={idx === safeIndex}
                    className={`mf-hero__thumb ${idx === safeIndex ? 'is-active' : ''}`}
                    onClick={() => setSelectedIndex(idx)}
                  >
                    <img src={item.image} alt={item.title} />
                    <span>
                      <strong>{item.title}</strong>
                      <small>{formatRub(item.price)}</small>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mf-hero__visual mf-reveal-visual">
            <div className="mf-hero__aura" aria-hidden="true" />
            <div
              ref={frameRef}
              className="mf-hero__frame"
              onMouseMove={handleFrameMove}
              onMouseLeave={handleFrameLeave}
            >
              <img
                ref={imgRef}
                key={active.image}
                src={active.image}
                alt={active.title}
                className="mf-hero__img"
              />
              <div ref={sheenRef} className="mf-hero__sheen" aria-hidden="true" />
              <div className="mf-hero__caption-bar">
                <span>{active.composition}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mf-container mf-hero-bar">
          <div className="mf-studio-item">
            <Clock size={18} className="mf-studio-item__icon" />
            <div>
              <h2>{settings.hoursTitle}</h2>
              <p>{settings.hoursDesc}</p>
            </div>
          </div>

          <div className="mf-studio-item">
            <ShieldCheck size={18} className="mf-studio-item__icon" />
            <div>
              <h2>{settings.guaranteeTitle}</h2>
              <p>{settings.guaranteeDesc}</p>
            </div>
          </div>

          <div className="mf-studio-item">
            <MapPin size={18} className="mf-studio-item__icon" />
            <div>
              <h2>Наши студии</h2>
              <p>{settings.studios.join(' · ')}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
