import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ImagePlus,
  Lock,
  LogOut,
  Pencil,
  PlusCircle,
  Settings,
  Sparkles,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Bouquet, ShopSettings } from '../types/bouquet';
import { formatRub } from './HeroPage';

interface OwnerModalProps {
  open: boolean;
  isOwner: boolean;
  bouquets: Bouquet[];
  settings: ShopSettings;
  initialEditId?: string | null;
  onClose: () => void;
  onAuthChange: (owner: boolean) => void;
  onBouquetsChanged: () => Promise<void>;
  onSettingsChanged: (next: ShopSettings) => void;
}

const COLOR_SWATCHES = [
  '#d78ea8',
  '#a799cb',
  '#d9a973',
  '#c8bda8',
  '#c96e84',
  '#94bdb4',
  '#c9463d',
];

type OwnerTab = 'hero' | 'catalog' | 'settings';

export const OwnerModal: React.FC<OwnerModalProps> = ({
  open,
  isOwner,
  bouquets,
  settings,
  initialEditId,
  onClose,
  onAuthChange,
  onBouquetsChanged,
  onSettingsChanged,
}) => {
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<OwnerTab>('hero');
  // null = list view, 'new' = add new bouquet, Bouquet = editing existing bouquet
  const [editorMode, setEditorMode] = useState<null | 'new' | Bouquet>(null);

  // Bouquet form state
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [composition, setComposition] = useState('');
  const [size, setSize] = useState('');
  const [section, setSection] = useState<'catalog' | 'hero'>('hero');
  const [accentColor, setAccentColor] = useState('#d78ea8');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  // Shop settings form state
  const [brandName, setBrandName] = useState(settings.brandName);
  const [brandSub, setBrandSub] = useState(settings.brandSub);
  const [geoLine, setGeoLine] = useState(settings.geoLine);
  const [studiosText, setStudiosText] = useState(settings.studios.join('\n'));
  const [tgUrl, setTgUrl] = useState(settings.telegramChannelUrl);
  const [mgr1Handle, setMgr1Handle] = useState(settings.managerPrimaryHandle);
  const [mgr1Label, setMgr1Label] = useState(settings.managerPrimaryLabel);
  const [mgr2Handle, setMgr2Handle] = useState(settings.managerSecondaryHandle);
  const [mgr2Label, setMgr2Label] = useState(settings.managerSecondaryLabel);
  const [settingsSaved, setSettingsSaved] = useState('');
  const [settingsError, setSettingsError] = useState('');

  useEffect(() => {
    setBrandName(settings.brandName);
    setBrandSub(settings.brandSub);
    setGeoLine(settings.geoLine);
    setStudiosText(settings.studios.join('\n'));
    setTgUrl(settings.telegramChannelUrl);
    setMgr1Handle(settings.managerPrimaryHandle);
    setMgr1Label(settings.managerPrimaryLabel);
    setMgr2Handle(settings.managerSecondaryHandle);
    setMgr2Label(settings.managerSecondaryLabel);
  }, [settings]);

  // If opened via direct "Заменить / изменить" button on a specific bouquet
  useEffect(() => {
    if (!open || !isOwner) return;
    if (initialEditId) {
      const target = bouquets.find((b) => b.id === initialEditId);
      if (target) {
        setTab(target.section === 'hero' ? 'hero' : 'catalog');
        openEditForm(target);
        return;
      }
    }
    setEditorMode(null);
    setFormError('');
    setFormSuccess('');
  }, [open, isOwner, initialEditId]);

  if (!open) return null;

  const heroItems = bouquets.filter((b) => b.section === 'hero');
  const catalogItems = bouquets.filter((b) => b.section !== 'hero');

  function openNewForm(targetSection: 'hero' | 'catalog') {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl('');
    setTitle('');
    setPrice('');
    setSubtitle('');
    setComposition('');
    setSize(targetSection === 'hero' ? 'Флагманский букет' : 'Авторский букет');
    setSection(targetSection);
    setAccentColor('#d78ea8');
    setFormError('');
    setFormSuccess('');
    setEditorMode('new');
  }

  function openEditForm(item: Bouquet) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl('');
    setTitle(item.title);
    setPrice(String(item.price));
    setSubtitle(item.subtitle || '');
    setComposition(item.composition || '');
    setSize(item.size || '');
    setSection(item.section);
    setAccentColor(item.accentColor || '#d78ea8');
    setFormError('');
    setFormSuccess('');
    setEditorMode(item);
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Неверный пароль');
      } else {
        setPassword('');
        onAuthChange(true);
      }
    } catch {
      setAuthError('Не удалось подключиться к серверу');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setEditorMode(null);
    onAuthChange(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setFile(selected);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(selected ? URL.createObjectURL(selected) : '');
  };

  const handleSaveBouquet = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    const isNew = editorMode === 'new';
    if (isNew && !file) {
      setFormError('Выберите фотографию букета');
      return;
    }
    const cleanPrice = price.replace(/[^\d]/g, '');
    if (!cleanPrice || Number(cleanPrice) <= 0) {
      setFormError('Укажите цену в рублях');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      if (file) fd.append('image', file);
      fd.append('title', title.trim() || 'Авторский букет');
      fd.append('price', cleanPrice);
      fd.append('subtitle', subtitle.trim());
      fd.append('composition', composition.trim());
      fd.append('size', size.trim());
      fd.append('section', section);
      fd.append('accentColor', accentColor);

      const url = isNew
        ? '/api/bouquets'
        : `/api/bouquets/${encodeURIComponent((editorMode as Bouquet).id)}`;
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PUT',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Ошибка сохранения');
      } else {
        await onBouquetsChanged();
        setFormSuccess(isNew ? 'Букет добавлен на сайт!' : 'Изменения сохранены на сайте!');
        setTimeout(() => {
          setEditorMode(null);
          setFormSuccess('');
        }, 700);
      }
    } catch {
      setFormError('Ошибка соединения с сервером');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/bouquets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      await onBouquetsChanged();
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsError('');
    setSettingsSaved('');
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandName,
          brandSub,
          geoLine,
          studios: studiosText
            .split(/\r?\n/)
            .map((s) => s.trim())
            .filter(Boolean),
          telegramChannelUrl: tgUrl,
          managerPrimaryHandle: mgr1Handle,
          managerPrimaryLabel: mgr1Label,
          managerSecondaryHandle: mgr2Handle,
          managerSecondaryLabel: mgr2Label,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsError(data.error || 'Не удалось сохранить настройки');
      } else {
        onSettingsChanged(data);
        setSettingsSaved('Настройки магазина обновлены на сайте!');
      }
    } catch {
      setSettingsError('Ошибка соединения с сервером');
    } finally {
      setSaving(false);
    }
  };

  const currentEditImage =
    previewUrl || (editorMode && editorMode !== 'new' ? editorMode.image : '');

  return (
    <div className="mf-overlay" role="dialog" aria-modal="true" aria-label="Панель владельца">
      <div className="mf-overlay__backdrop" onClick={onClose} />
      <div className="mf-modal mf-modal--wide">
        <div className="mf-modal__head">
          <div className="mf-modal__title-row">
            <Lock size={18} />
            <h2>Управление магазином</h2>
          </div>
          <div className="mf-modal__head-actions">
            {isOwner && (
              <button
                type="button"
                className="mf-btn-ghost mf-btn-sm"
                onClick={handleLogout}
                title="Выйти из режима владельца"
              >
                <LogOut size={15} />
                <span>Выйти</span>
              </button>
            )}
            <button type="button" className="mf-icon-close" onClick={onClose} aria-label="Закрыть">
              <X size={20} />
            </button>
          </div>
        </div>

        {!isOwner ? (
          <form className="mf-owner-login" onSubmit={handleLogin}>
            <p>
              Войдите по паролю владельца, чтобы менять фото и цены букетов на главной странице, в
              дуговой карусели, а также обновлять название, адреса и Telegram магазина.
            </p>
            <label className="mf-field">
              <span>Пароль владельца</span>
              <input
                type="password"
                className="mf-input"
                placeholder="Введите пароль"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                required
              />
            </label>
            {authError && <p className="mf-form-error">{authError}</p>}
            <button type="submit" className="mf-btn-primary mf-btn-full" disabled={authLoading}>
              {authLoading ? 'Проверка...' : 'Войти как владелец'}
            </button>
          </form>
        ) : (
          <div className="mf-owner-panel">
            {/* Clear 3-tab navigation */}
            <div className="mf-owner-tabs mf-owner-tabs--3" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'hero'}
                className={tab === 'hero' ? 'is-active' : ''}
                onClick={() => {
                  setTab('hero');
                  setEditorMode(null);
                }}
              >
                <Sparkles size={15} />
                <span>Главная ({heroItems.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'catalog'}
                className={tab === 'catalog' ? 'is-active' : ''}
                onClick={() => {
                  setTab('catalog');
                  setEditorMode(null);
                }}
              >
                <Store size={15} />
                <span>Дуга ({catalogItems.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'settings'}
                className={tab === 'settings' ? 'is-active' : ''}
                onClick={() => {
                  setTab('settings');
                  setEditorMode(null);
                }}
              >
                <Settings size={15} />
                <span>Магазин</span>
              </button>
            </div>

            {/* Bouquet Editor (Add or Replace Photo & Edit) */}
            {editorMode ? (
              <form className="mf-owner-form" onSubmit={handleSaveBouquet}>
                <button
                  type="button"
                  className="mf-owner-back"
                  onClick={() => setEditorMode(null)}
                >
                  <ArrowLeft size={15} />
                  <span>Назад к списку</span>
                </button>

                <label className="mf-upload-zone">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="mf-sr-only"
                  />
                  {currentEditImage ? (
                    <div className="mf-upload-existing">
                      <img src={currentEditImage} alt="Фото букета" className="mf-upload-preview" />
                      <span className="mf-upload-replace-badge">
                        <ImagePlus size={15} />
                        <span>{file ? 'Новое фото выбрано' : 'Нажмите, чтобы заменить фото'}</span>
                      </span>
                    </div>
                  ) : (
                    <div className="mf-upload-placeholder">
                      <Upload size={24} />
                      <strong>Загрузить фото цветов</strong>
                      <span>JPG, PNG или WebP до 10 МБ</span>
                    </div>
                  )}
                </label>

                <div className="mf-form-row">
                  <label className="mf-field">
                    <span>Название букета</span>
                    <input
                      type="text"
                      className="mf-input"
                      placeholder="Например, Грандиозные корзины роз"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </label>

                  <label className="mf-field">
                    <span>Цена (₽) *</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      className="mf-input"
                      placeholder="Например, 5490"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      required
                    />
                  </label>
                </div>

                <div className="mf-form-row">
                  <label className="mf-field">
                    <span>Короткая подпись</span>
                    <input
                      type="text"
                      className="mf-input"
                      placeholder="Например, Стоимость всех корзин"
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                    />
                  </label>

                  <label className="mf-field">
                    <span>Раздел сайта</span>
                    <select
                      className="mf-input"
                      value={section}
                      onChange={(e) => setSection(e.target.value as 'hero' | 'catalog')}
                    >
                      <option value="hero">1-й экран — Главная (1–3 крупных)</option>
                      <option value="catalog">2-й экран — Дуга всех букетов</option>
                    </select>
                  </label>
                </div>

                <label className="mf-field">
                  <span>Состав / описание</span>
                  <input
                    type="text"
                    className="mf-input"
                    placeholder="Розы, гортензия, фирменная упаковка"
                    value={composition}
                    onChange={(e) => setComposition(e.target.value)}
                  />
                </label>

                {section === 'catalog' && (
                  <div className="mf-field">
                    <span>Цвет фона дуги для этого букета</span>
                    <div className="mf-swatches">
                      {COLOR_SWATCHES.map((col) => (
                        <button
                          key={col}
                          type="button"
                          className={`mf-swatch ${accentColor === col ? 'is-active' : ''}`}
                          style={{ backgroundColor: col }}
                          onClick={() => setAccentColor(col)}
                          aria-label={`Цвет ${col}`}
                        />
                      ))}
                      <input
                        type="color"
                        value={accentColor}
                        onChange={(e) => setAccentColor(e.target.value)}
                        className="mf-swatch-picker"
                        aria-label="Свой цвет фона"
                      />
                    </div>
                  </div>
                )}

                {formError && <p className="mf-form-error">{formError}</p>}
                {formSuccess && (
                  <p className="mf-form-success">
                    <Check size={15} />
                    <span>{formSuccess}</span>
                  </p>
                )}

                <button type="submit" className="mf-btn-primary mf-btn-full" disabled={saving}>
                  {saving
                    ? 'Сохраняем...'
                    : editorMode === 'new'
                      ? 'Опубликовать на сайте'
                      : 'Сохранить изменения'}
                </button>
              </form>
            ) : tab === 'hero' ? (
              <div className="mf-owner-section">
                <div className="mf-owner-tip">
                  Здесь показаны крупные предложения с <strong>1-й страницы</strong> (рекомендуется
                  1–3 букета). Нажмите <strong>«Заменить»</strong>, чтобы поменять фото или цену.
                </div>

                <ul className="mf-owner-list">
                  {heroItems.map((item) => (
                    <li key={item.id} className="mf-owner-item">
                      <img src={item.image} alt={item.title} />
                      <div className="mf-owner-item__meta">
                        <strong>{item.title}</strong>
                        <span>{formatRub(item.price)}</span>
                      </div>
                      <button
                        type="button"
                        className="mf-owner-edit-btn"
                        onClick={() => openEditForm(item)}
                      >
                        <Pencil size={14} />
                        <span>Заменить</span>
                      </button>
                      {heroItems.length > 1 && (
                        <button
                          type="button"
                          className="mf-cart-item__del"
                          aria-label={`Удалить ${item.title}`}
                          onClick={() => handleDelete(item.id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>

                {heroItems.length < 3 && (
                  <button
                    type="button"
                    className="mf-btn-secondary mf-btn-full"
                    onClick={() => openNewForm('hero')}
                  >
                    <PlusCircle size={17} />
                    <span>Добавить предложение на главную ({heroItems.length}/3)</span>
                  </button>
                )}
              </div>
            ) : tab === 'catalog' ? (
              <div className="mf-owner-section">
                <div className="mf-owner-tip">
                  Все букеты из <strong>дуговой карусели</strong>. Можно заменить фото/цену у любого
                  букета или добавить новый.
                </div>

                <button
                  type="button"
                  className="mf-btn-primary mf-btn-full"
                  onClick={() => openNewForm('catalog')}
                >
                  <PlusCircle size={17} />
                  <span>Добавить букет в дугу</span>
                </button>

                <ul className="mf-owner-list">
                  {catalogItems.map((item) => (
                    <li key={item.id} className="mf-owner-item">
                      <img src={item.image} alt={item.title} />
                      <div className="mf-owner-item__meta">
                        <strong>{item.title}</strong>
                        <span>{formatRub(item.price)}</span>
                      </div>
                      <button
                        type="button"
                        className="mf-owner-edit-btn"
                        onClick={() => openEditForm(item)}
                      >
                        <Pencil size={14} />
                        <span>Заменить</span>
                      </button>
                      <button
                        type="button"
                        className="mf-cart-item__del"
                        aria-label={`Удалить ${item.title}`}
                        onClick={() => handleDelete(item.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <form className="mf-owner-form" onSubmit={handleSaveSettings}>
                <div className="mf-owner-tip">
                  Измените название, адреса и ссылки — весь сайт и <strong>3D QR-дерево</strong>{' '}
                  автоматически перестроятся под ваш цветочный магазин.
                </div>

                <div className="mf-form-row">
                  <label className="mf-field">
                    <span>Название магазина</span>
                    <input
                      type="text"
                      className="mf-input"
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      required
                    />
                  </label>
                  <label className="mf-field">
                    <span>Подпись под логотипом</span>
                    <input
                      type="text"
                      className="mf-input"
                      value={brandSub}
                      onChange={(e) => setBrandSub(e.target.value)}
                    />
                  </label>
                </div>

                <label className="mf-field">
                  <span>Город и режим работы (строка на главной)</span>
                  <input
                    type="text"
                    className="mf-input"
                    value={geoLine}
                    onChange={(e) => setGeoLine(e.target.value)}
                  />
                </label>

                <label className="mf-field">
                  <span>Адреса студий (каждый адрес с новой строки)</span>
                  <textarea
                    className="mf-textarea"
                    rows={3}
                    value={studiosText}
                    onChange={(e) => setStudiosText(e.target.value)}
                  />
                </label>

                <label className="mf-field">
                  <span>Ссылка на Telegram-канал (для 3D QR-дерева)</span>
                  <input
                    type="text"
                    className="mf-input"
                    placeholder="https://t.me/yourshop"
                    value={tgUrl}
                    onChange={(e) => setTgUrl(e.target.value)}
                  />
                </label>

                <div className="mf-form-row">
                  <label className="mf-field">
                    <span>Зона 1 (название)</span>
                    <input
                      type="text"
                      className="mf-input"
                      value={mgr1Label}
                      onChange={(e) => setMgr1Label(e.target.value)}
                    />
                  </label>
                  <label className="mf-field">
                    <span>Менеджер 1 (@telegram)</span>
                    <input
                      type="text"
                      className="mf-input"
                      value={mgr1Handle}
                      onChange={(e) => setMgr1Handle(e.target.value)}
                    />
                  </label>
                </div>

                <div className="mf-form-row">
                  <label className="mf-field">
                    <span>Зона 2 (название)</span>
                    <input
                      type="text"
                      className="mf-input"
                      value={mgr2Label}
                      onChange={(e) => setMgr2Label(e.target.value)}
                    />
                  </label>
                  <label className="mf-field">
                    <span>Менеджер 2 (@telegram)</span>
                    <input
                      type="text"
                      className="mf-input"
                      value={mgr2Handle}
                      onChange={(e) => setMgr2Handle(e.target.value)}
                    />
                  </label>
                </div>

                {settingsError && <p className="mf-form-error">{settingsError}</p>}
                {settingsSaved && (
                  <p className="mf-form-success">
                    <Check size={15} />
                    <span>{settingsSaved}</span>
                  </p>
                )}

                <button type="submit" className="mf-btn-primary mf-btn-full" disabled={saving}>
                  {saving ? 'Сохраняем...' : 'Сохранить настройки магазина'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
