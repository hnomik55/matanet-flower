import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navbar } from './components/Navbar';
import { HeroPage } from './components/HeroPage';
import { CatalogArcPage } from './components/CatalogArcPage';
import { OrderSection } from './components/OrderSection';
import { TelegramTreeQrSection } from './components/TelegramTreeQrSection';
import { InteractivePetalsOverlay } from './components/InteractivePetalsOverlay';
import { CartDrawer } from './components/CartDrawer';
import { OwnerModal } from './components/OwnerModal';
import type { Bouquet, CartItem, SectionId, ShopSettings } from './types/bouquet';

const SECTION_IDS: SectionId[] = ['home', 'bouquets', 'order', 'telegram'];

const DEFAULT_SETTINGS: ShopSettings = {
  brandName: 'MATANET',
  brandSub: 'flower',
  geoLine: 'Москва, Мытищи и МО — доставка 24 часа',
  hoursTitle: 'Работаем 24 часа',
  hoursDesc: 'Круглосуточная сборка и доставка по Москве, Мытищам и МО.',
  guaranteeTitle: 'Гарантия свежести 48 часов',
  guaranteeDesc: 'Отбираем каждый цветок вручную и шлём фото перед доставкой.',
  studios: [
    'ул. Разведчика Абеля, 3А',
    'ул. 2-я Институтская, 24',
    'ул. Очаковское шоссе, 5к4',
  ],
  telegramChannelUrl: 'https://t.me/matanetflower',
  telegramChannelHandle: '@matanetflower',
  managerPrimaryHandle: 'matanetflower_moscow2',
  managerPrimaryLabel: 'Москва и МО',
  managerSecondaryHandle: 'matanetflower_delivery',
  managerSecondaryLabel: 'Мытищи',
};

export const App: React.FC = () => {
  const [activeSection, setActiveSection] = useState<SectionId>('home');
  const [heroBouquets, setHeroBouquets] = useState<Bouquet[]>([]);
  const [catalogBouquets, setCatalogBouquets] = useState<Bouquet[]>([]);
  const [allBouquets, setAllBouquets] = useState<Bouquet[]>([]);
  const [settings, setSettings] = useState<ShopSettings>(DEFAULT_SETTINGS);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartBump, setCartBump] = useState(false);

  const [isOwner, setIsOwner] = useState(false);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [initialEditId, setInitialEditId] = useState<string | null>(null);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('mf_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [petalsEnabled, setPetalsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('mf_petals');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const cartIconRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('mf_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('mf_petals', petalsEnabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [petalsEnabled]);

  const fetchBouquets = useCallback(async () => {
    try {
      const res = await fetch('/api/bouquets');
      if (!res.ok) return;
      const data = await res.json();
      setHeroBouquets(data.hero || []);
      setCatalogBouquets(data.catalog || []);
      setAllBouquets(data.all || []);
    } catch {
      // ignore transient network error
    }
  }, []);

  useEffect(() => {
    fetchBouquets();
    fetch('/api/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setSettings((prev) => ({ ...prev, ...d }));
      })
      .catch(() => {});
    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((d) => setIsOwner(Boolean(d.isOwner)))
      .catch(() => {});
  }, [fetchBouquets]);

  useEffect(() => {
    const onScroll = () => {
      const threshold = window.innerHeight * 0.35;
      let current: SectionId = 'home';
      for (const id of SECTION_IDS) {
        const el = document.getElementById(id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= threshold) {
          current = id;
        }
      }
      setActiveSection(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToSection = (id: SectionId) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const openOwnerForBouquet = (id: string) => {
    setInitialEditId(id);
    setOwnerOpen(true);
  };

  const flyToCart = (bouquet: Bouquet, sourceEl?: HTMLElement | null) => {
    const cartEl = cartIconRef.current;
    if (!sourceEl || !cartEl) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const srcRect = sourceEl.getBoundingClientRect();
    const dstRect = cartEl.getBoundingClientRect();
    const flyer = document.createElement('img');
    flyer.src = bouquet.image;
    flyer.className = 'mf-flyer';
    flyer.style.left = `${srcRect.left + srcRect.width / 2 - 26}px`;
    flyer.style.top = `${srcRect.top + srcRect.height / 2 - 26}px`;
    document.body.appendChild(flyer);

    const dx = dstRect.left + dstRect.width / 2 - (srcRect.left + srcRect.width / 2);
    const dy = dstRect.top + dstRect.height / 2 - (srcRect.top + srcRect.height / 2);
    const lift = Math.min(140, Math.abs(dy) * 0.3 + 50);

    const anim = flyer.animate(
      [
        { transform: 'translate3d(0, 0, 0) scale(1) rotate(0deg)', opacity: 1 },
        {
          transform: `translate3d(${dx * 0.45}px, ${dy * 0.45 - lift}px, 0) scale(0.7) rotate(-10deg)`,
          opacity: 0.95,
          offset: 0.48,
        },
        { transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.25) rotate(-18deg)`, opacity: 0.15 },
      ],
      { duration: 760, easing: 'cubic-bezier(0.5, 0, 0.2, 1)' }
    );
    anim.onfinish = () => flyer.remove();
  };

  const handleAddToCart = (bouquet: Bouquet, sourceEl?: HTMLElement | null) => {
    flyToCart(bouquet, sourceEl);
    setCart((prev) => {
      const existing = prev.find((it) => it.bouquet.id === bouquet.id);
      if (existing) {
        return prev.map((it) =>
          it.bouquet.id === bouquet.id ? { ...it, quantity: it.quantity + 1 } : it
        );
      }
      return [...prev, { bouquet, quantity: 1 }];
    });
    setCartBump(true);
    window.setTimeout(() => setCartBump(false), 340);
  };

  const handleUpdateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((it) => (it.bouquet.id === id ? { ...it, quantity: it.quantity + delta } : it))
        .filter((it) => it.quantity > 0)
    );
  };

  const handleRemove = (id: string) => {
    setCart((prev) => prev.filter((it) => it.bouquet.id !== id));
  };

  const cartCount = cart.reduce((sum, it) => sum + it.quantity, 0);

  return (
    <div className="mf-app">
      <Navbar
        activeSection={activeSection}
        brandName={settings.brandName}
        brandSub={settings.brandSub}
        onNavigate={scrollToSection}
        cartCount={cartCount}
        cartBump={cartBump}
        onOpenCart={() => setCartOpen(true)}
        isOwner={isOwner}
        onOpenOwner={() => {
          setInitialEditId(null);
          setOwnerOpen(true);
        }}
        cartIconRef={cartIconRef}
        theme={theme}
        onChangeTheme={setTheme}
        petalsEnabled={petalsEnabled}
        onTogglePetals={() => setPetalsEnabled((p) => !p)}
      />

      <main className="mf-main">
        <InteractivePetalsOverlay active={petalsEnabled && activeSection !== 'telegram'} />

        <HeroPage
          heroBouquets={heroBouquets}
          catalogCount={catalogBouquets.length}
          settings={settings}
          isOwner={isOwner}
          onAddToCart={handleAddToCart}
          onGoToCatalog={() => scrollToSection('bouquets')}
          onEditBouquet={openOwnerForBouquet}
        />

        <CatalogArcPage
          bouquets={catalogBouquets}
          cartCount={cartCount}
          isOwner={isOwner}
          onAddToCart={handleAddToCart}
          onGoToOrder={() => scrollToSection('order')}
          onEditBouquet={openOwnerForBouquet}
        />

        <OrderSection
          items={cart}
          settings={settings}
          onUpdateQty={handleUpdateQty}
          onRemove={handleRemove}
          onScrollToBouquets={() => scrollToSection('bouquets')}
        />

        <TelegramTreeQrSection settings={settings} />
      </main>

      <CartDrawer
        open={cartOpen}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemove={handleRemove}
        onClear={() => setCart([])}
      />

      <OwnerModal
        open={ownerOpen}
        isOwner={isOwner}
        bouquets={allBouquets}
        settings={settings}
        initialEditId={initialEditId}
        onClose={() => {
          setOwnerOpen(false);
          setInitialEditId(null);
        }}
        onAuthChange={setIsOwner}
        onBouquetsChanged={fetchBouquets}
        onSettingsChanged={setSettings}
      />
    </div>
  );
};

export default App;
