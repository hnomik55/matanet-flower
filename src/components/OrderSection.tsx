import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUp, Check, Minus, Plus, Send, Tag, Trash2 } from 'lucide-react';
import type { CartItem, ShopSettings } from '../types/bouquet';
import { formatRub } from './HeroPage';

interface OrderSectionProps {
  items: CartItem[];
  settings: ShopSettings;
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onScrollToBouquets: () => void;
}

type DeliveryZone = 'primary' | 'secondary' | 'pickup';

const PROMO_CODES: Record<string, { type: 'percent' | 'fixed'; value: number; label: string }> = {
  MATANET10: { type: 'percent', value: 10, label: 'Скидка 10% на букеты' },
  FLOWERS500: { type: 'fixed', value: 500, label: 'Скидка 500 ₽' },
  TG5: { type: 'percent', value: 5, label: 'Скидка 5% подписчику ТГК' },
};

export const OrderSection: React.FC<OrderSectionProps> = ({
  items,
  settings,
  onUpdateQty,
  onRemove,
  onScrollToBouquets,
}) => {
  const [zone, setZone] = useState<DeliveryZone>('primary');
  const [studio, setStudio] = useState(settings.studios[0] || '');
  const [address, setAddress] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [contact, setContact] = useState('');
  const [deliveryTime, setDeliveryTime] = useState('');
  const [cardText, setCardText] = useState('');

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoStatus, setPromoStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (settings.studios.length > 0 && !settings.studios.includes(studio)) {
      setStudio(settings.studios[0]);
    }
  }, [settings.studios, studio]);

  const subtotal = useMemo(
    () => items.reduce((sum, it) => sum + it.bouquet.price * it.quantity, 0),
    [items]
  );

  const discount = useMemo(() => {
    if (!appliedPromo || subtotal === 0) return 0;
    const rule = PROMO_CODES[appliedPromo];
    if (!rule) return 0;
    if (rule.type === 'percent') return Math.round((subtotal * rule.value) / 100);
    return Math.min(subtotal, rule.value);
  }, [appliedPromo, subtotal]);

  const estimatedDelivery = useMemo(() => {
    if (subtotal === 0 || zone === 'pickup') return 0;
    if (zone === 'secondary') return subtotal >= 7000 ? 0 : 350;
    return subtotal >= 10000 ? 0 : 600;
  }, [subtotal, zone]);

  const estimatedTotal = Math.max(0, subtotal - discount + estimatedDelivery);

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setAppliedPromo(null);
      setPromoStatus(null);
      return;
    }
    const found = PROMO_CODES[code];
    if (found) {
      setAppliedPromo(code);
      setPromoStatus({ ok: true, text: `${code}: ${found.label}` });
    } else {
      setAppliedPromo(null);
      setPromoStatus({ ok: false, text: 'Промокод не найден — проверим вручную при заказе' });
    }
  };

  const managerHandle =
    zone === 'secondary' ? settings.managerSecondaryHandle : settings.managerPrimaryHandle;

  const telegramOrderHref = useMemo(() => {
    const zoneLabel =
      zone === 'pickup'
        ? `Самовывоз (${studio})`
        : zone === 'secondary'
          ? settings.managerSecondaryLabel
          : settings.managerPrimaryLabel;

    const lines = [
      `Здравствуйте! Заявка с сайта ${settings.brandName}:`,
      '',
      ...items.map(
        (it, i) =>
          `${i + 1}. ${it.bouquet.title} × ${it.quantity} — ${formatRub(it.bouquet.price * it.quantity)}`
      ),
      '',
      `Способ получения: ${zoneLabel}`,
      zone !== 'pickup' && address.trim() ? `Адрес: ${address.trim()}` : '',
      deliveryTime.trim() ? `Дата и время: ${deliveryTime.trim()}` : '',
      customerName.trim() ? `Имя: ${customerName.trim()}` : '',
      contact.trim() ? `Контакт: ${contact.trim()}` : '',
      cardText.trim() ? `Текст открытки: ${cardText.trim()}` : '',
      promoInput.trim() ? `Промокод: ${promoInput.trim().toUpperCase()}` : '',
      discount > 0 ? `Скидка: −${formatRub(discount)}` : '',
      estimatedDelivery > 0
        ? `Примерная доставка: ~${formatRub(estimatedDelivery)}`
        : 'Доставка: 0 ₽',
      `Примерная итоговая стоимость: ~${formatRub(estimatedTotal)}`,
    ].filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''));

    return `https://t.me/${managerHandle}?text=${encodeURIComponent(lines.join('\n'))}`;
  }, [
    address,
    cardText,
    contact,
    customerName,
    deliveryTime,
    discount,
    estimatedDelivery,
    estimatedTotal,
    items,
    managerHandle,
    promoInput,
    studio,
    zone,
  ]);

  return (
    <section id="order" className="mf-order-section">
      <div className="mf-container">
        <div className="mf-order-head">
          <h2>Оформление заказа</h2>
          <p>
            Укажите адрес, время и промокод — сразу рассчитаем примерную стоимость и передадим
            готовый заказ флористу.
          </p>
        </div>

        <div className="mf-order-grid">
          {/* Left: Selected bouquets already in cart */}
          <div className="mf-order-card">
            <div className="mf-order-card__head">
              <h3>Выбранные букеты</h3>
              <span className="mf-order-card__count">
                {items.reduce((s, it) => s + it.quantity, 0)} шт.
              </span>
            </div>

            {items.length === 0 ? (
              <div className="mf-order-empty">
                <p>Корзина пока пустая</p>
                <span>
                  Поднимитесь выше и добавьте флагманские корзины или любой букет из дуговой
                  карусели.
                </span>
                <button
                  type="button"
                  className="mf-btn-secondary"
                  onClick={onScrollToBouquets}
                >
                  <ArrowUp size={16} />
                  <span>Выбрать букет</span>
                </button>
              </div>
            ) : (
              <ul className="mf-cart-list">
                {items.map(({ bouquet, quantity }) => (
                  <li key={bouquet.id} className="mf-cart-item">
                    <img src={bouquet.image} alt={bouquet.title} className="mf-cart-item__img" />
                    <div className="mf-cart-item__info">
                      <div className="mf-cart-item__title">{bouquet.title}</div>
                      <div className="mf-cart-item__price">
                        {formatRub(bouquet.price * quantity)}
                      </div>
                      <div className="mf-cart-item__controls">
                        <button
                          type="button"
                          aria-label="Уменьшить количество"
                          onClick={() => onUpdateQty(bouquet.id, -1)}
                        >
                          <Minus size={14} />
                        </button>
                        <span>{quantity}</span>
                        <button
                          type="button"
                          aria-label="Увеличить количество"
                          onClick={() => onUpdateQty(bouquet.id, 1)}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="mf-cart-item__del"
                      aria-label={`Удалить ${bouquet.title}`}
                      onClick={() => onRemove(bouquet.id)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* Promo code */}
            <form className="mf-promo-box" onSubmit={handleApplyPromo}>
              <label className="mf-field">
                <span>Промокод (если есть)</span>
                <div className="mf-promo-row">
                  <input
                    type="text"
                    className="mf-input"
                    placeholder="Например, MATANET10"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                  />
                  <button type="submit" className="mf-btn-secondary mf-promo-btn">
                    <Tag size={15} />
                    <span>Применить</span>
                  </button>
                </div>
              </label>
              {promoStatus && (
                <p className={promoStatus.ok ? 'mf-form-success' : 'mf-form-note'}>
                  {promoStatus.ok && <Check size={14} />}
                  <span>{promoStatus.text}</span>
                </p>
              )}
            </form>

            {/* Price summary */}
            <div className="mf-order-summary">
              <div className="mf-order-summary__row">
                <span>Букеты</span>
                <strong>{formatRub(subtotal)}</strong>
              </div>
              {discount > 0 && (
                <div className="mf-order-summary__row is-discount">
                  <span>Скидка ({appliedPromo})</span>
                  <strong>−{formatRub(discount)}</strong>
                </div>
              )}
              <div className="mf-order-summary__row">
                <span>Примерная доставка</span>
                <strong>
                  {estimatedDelivery === 0 ? 'Бесплатно' : `~${formatRub(estimatedDelivery)}`}
                </strong>
              </div>
              <div className="mf-order-summary__total">
                <span>Примерная стоимость</span>
                <strong>{subtotal > 0 ? `~${formatRub(estimatedTotal)}` : '0 ₽'}</strong>
              </div>
            </div>
          </div>

          {/* Right: Delivery details */}
          <div className="mf-order-card">
            <div className="mf-order-card__head">
              <h3>Доставка и контакты</h3>
            </div>

            <div className="mf-zone-tabs" role="group" aria-label="Зона доставки">
              <button
                type="button"
                className={zone === 'primary' ? 'is-active' : ''}
                onClick={() => setZone('primary')}
              >
                {settings.managerPrimaryLabel}
              </button>
              <button
                type="button"
                className={zone === 'secondary' ? 'is-active' : ''}
                onClick={() => setZone('secondary')}
              >
                {settings.managerSecondaryLabel}
              </button>
              <button
                type="button"
                className={zone === 'pickup' ? 'is-active' : ''}
                onClick={() => setZone('pickup')}
              >
                Самовывоз
              </button>
            </div>

            <div className="mf-order-fields">
              {zone === 'pickup' ? (
                <label className="mf-field">
                  <span>Выберите студию для самовывоза</span>
                  <select
                    className="mf-input"
                    value={studio}
                    onChange={(e) => setStudio(e.target.value)}
                  >
                    {settings.studios.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="mf-field">
                  <span>Адрес доставки</span>
                  <input
                    type="text"
                    className="mf-input"
                    placeholder="Улица, дом, подъезд, квартира"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </label>
              )}

              <div className="mf-form-row">
                <label className="mf-field">
                  <span>Ваше имя</span>
                  <input
                    type="text"
                    className="mf-input"
                    placeholder="Как к вам обращаться"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                </label>

                <label className="mf-field">
                  <span>Телефон или @telegram</span>
                  <input
                    type="text"
                    className="mf-input"
                    placeholder="+7 (999) 000-00-00"
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                  />
                </label>
              </div>

              <label className="mf-field">
                <span>Желаемые дата и время</span>
                <input
                  type="text"
                  className="mf-input"
                  placeholder="Например, сегодня к 19:00"
                  value={deliveryTime}
                  onChange={(e) => setDeliveryTime(e.target.value)}
                />
              </label>

              <label className="mf-field">
                <span>Текст открытки (в подарок)</span>
                <textarea
                  className="mf-textarea"
                  rows={3}
                  placeholder="Напишите пожелание — аккуратно подпишем открытку к букету"
                  value={cardText}
                  onChange={(e) => setCardText(e.target.value)}
                />
              </label>
            </div>

            <div className="mf-order-submit">
              {items.length > 0 ? (
                <a
                  href={telegramOrderHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mf-btn-primary mf-btn-full"
                >
                  <Send size={17} />
                  <span>Оформить заказ в Telegram</span>
                </a>
              ) : (
                <button
                  type="button"
                  className="mf-btn-primary mf-btn-full"
                  onClick={onScrollToBouquets}
                >
                  <span>Сначала выберите букет выше</span>
                </button>
              )}
              <p className="mf-order-hint">
                Точную стоимость доставки подтвердит менеджер{' '}
                <strong>@{managerHandle}</strong> перед оплатой.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
