import React, { useEffect, useRef, useState } from 'react';
import { Lock, Moon, ShoppingBag, SlidersHorizontal, Sparkles, Sun, Unlock } from 'lucide-react';
import type { SectionId } from '../types/bouquet';

interface NavbarProps {
  activeSection: SectionId;
  brandName: string;
  brandSub: string;
  onNavigate: (section: SectionId) => void;
  cartCount: number;
  cartBump: boolean;
  onOpenCart: () => void;
  isOwner: boolean;
  onOpenOwner: () => void;
  cartIconRef: React.RefObject<HTMLButtonElement>;
  theme: 'light' | 'dark';
  onChangeTheme: (theme: 'light' | 'dark') => void;
  petalsEnabled: boolean;
  onTogglePetals: () => void;
}

const NAV_ITEMS: { id: SectionId; label: string }[] = [
  { id: 'home', label: 'Главная' },
  { id: 'bouquets', label: 'Букеты' },
  { id: 'order', label: 'Заказ' },
  { id: 'telegram', label: 'Telegram' },
];

export const Navbar: React.FC<NavbarProps> = ({
  activeSection,
  brandName,
  brandSub,
  onNavigate,
  cartCount,
  cartBump,
  onOpenCart,
  isOwner,
  onOpenOwner,
  cartIconRef,
  theme,
  onChangeTheme,
  petalsEnabled,
  onTogglePetals,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsWrapRef = useRef<HTMLDivElement | null>(null);

  const isCatalog = activeSection === 'bouquets';
  const activeIdx = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.id === activeSection)
  );

  useEffect(() => {
    if (!settingsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (settingsWrapRef.current && !settingsWrapRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSettingsOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [settingsOpen]);

  return (
    <header className={`mf-nav ${isCatalog ? 'mf-nav--catalog' : ''}`}>
      <div className="mf-nav__inner">
        <button
          type="button"
          className="mf-brand"
          onClick={() => onNavigate('home')}
          aria-label={`${brandName} — На главную`}
        >
          <span className="mf-brand__mark" aria-hidden="true">
            <svg viewBox="0 0 36 36" fill="none" className="mf-brand__poppy">
              <circle cx="18" cy="18" r="18" fill="currentColor" fillOpacity="0.09" />
              <path
                d="M18 11C15.5 7.5 10.5 8 9.5 12.2C8.6 15.8 11.4 18.4 14.2 19C11.2 20.5 10.6 25 14 26.8C16.4 28.1 18 26.2 18 24.4C18 26.2 19.6 28.1 22 26.8C25.4 25 24.8 20.5 21.8 19C24.6 18.4 27.4 15.8 26.5 12.2C25.5 8 20.5 7.5 18 11Z"
                fill="var(--poppy)"
              />
              <circle cx="18" cy="18" r="3.4" fill="var(--ink)" />
              <circle cx="18" cy="18" r="1.2" fill="var(--bg-cream)" />
            </svg>
          </span>
          <span className="mf-brand__text">
            <span className="mf-brand__name">{brandName}</span>
            {brandSub && <span className="mf-brand__sub">{brandSub}</span>}
          </span>
        </button>

        <nav className="mf-pill-nav" aria-label="Основная навигация">
          <div className="mf-pill-nav__track mf-pill-nav__track--4">
            <span
              className="mf-pill-nav__indicator mf-pill-nav__indicator--4"
              style={{ transform: `translateX(${activeIdx * 100}%)` }}
              aria-hidden="true"
            />
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`mf-pill-nav__btn ${activeSection === item.id ? 'is-active' : ''}`}
                onClick={() => onNavigate(item.id)}
                aria-current={activeSection === item.id ? 'true' : undefined}
              >
                {item.label}
              </button>
            ))}
          </div>
        </nav>

        <div className="mf-nav__actions">
          <div ref={settingsWrapRef} className="mf-settings-wrap">
            <button
              type="button"
              className={`mf-chip-icon ${settingsOpen ? 'is-owner' : ''}`}
              onClick={() => setSettingsOpen((o) => !o)}
              title="Настройки: тема и лепестки"
              aria-label="Открыть настройки темы и лепестков"
              aria-expanded={settingsOpen}
            >
              <SlidersHorizontal size={17} />
            </button>

            {settingsOpen && (
              <div className="mf-settings-popover" role="dialog" aria-label="Настройки сайта">
                <div className="mf-settings-popover__title">Настройки вида</div>

                <div className="mf-settings-row">
                  <span className="mf-settings-row__label">
                    <Sparkles size={15} />
                    <span>Лепестки</span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={petalsEnabled}
                    aria-label={petalsEnabled ? 'Выключить лепестки' : 'Включить лепестки'}
                    className={`mf-switch ${petalsEnabled ? 'is-on' : ''}`}
                    onClick={onTogglePetals}
                  >
                    <span className="mf-switch__thumb" />
                  </button>
                </div>

                <div className="mf-settings-row__label">Тема</div>
                <div className="mf-theme-seg" role="group" aria-label="Выбор темы">
                  <button
                    type="button"
                    className={theme === 'light' ? 'is-active' : ''}
                    onClick={() => onChangeTheme('light')}
                  >
                    <Sun size={14} />
                    <span>Белая</span>
                  </button>
                  <button
                    type="button"
                    className={theme === 'dark' ? 'is-active' : ''}
                    onClick={() => onChangeTheme('dark')}
                  >
                    <Moon size={14} />
                    <span>Чёрная</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className={`mf-chip-icon ${isOwner ? 'is-owner' : ''}`}
            onClick={onOpenOwner}
            title={isOwner ? 'Панель владельца (вход выполнен)' : 'Вход для владельца'}
            aria-label={isOwner ? 'Открыть панель владельца' : 'Вход для владельца'}
          >
            {isOwner ? <Unlock size={17} /> : <Lock size={17} />}
          </button>

          <button
            ref={cartIconRef}
            type="button"
            className={`mf-chip-icon mf-cart-btn ${cartBump ? 'is-bumped' : ''}`}
            onClick={onOpenCart}
            aria-label={`Корзина, товаров: ${cartCount}`}
          >
            <ShoppingBag size={18} />
            {cartCount > 0 && <span className="mf-cart-badge">{cartCount}</span>}
          </button>

          <button
            type="button"
            className="mf-btn-cta"
            onClick={() => onNavigate('order')}
          >
            Оформить
          </button>
        </div>
      </div>
    </header>
  );
};
