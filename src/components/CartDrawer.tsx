import React, { useState } from 'react';
import { Minus, Plus, Send, Trash2, X } from 'lucide-react';
import type { CartItem } from '../types/bouquet';
import { formatRub } from './HeroPage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  items,
  onClose,
  onUpdateQty,
  onRemove,
  onClear,
}) => {
  const [city, setCity] = useState<'moscow' | 'mytishchi'>('moscow');
  const [note, setNote] = useState('');

  if (!open) return null;

  const total = items.reduce((sum, it) => sum + it.bouquet.price * it.quantity, 0);
  const managerHandle = city === 'moscow' ? 'matanetflower_moscow2' : 'matanetflower_delivery';

  const buildTelegramOrderUrl = () => {
    const lines = [
      'Здравствуйте! Хочу оформить заказ в MATANET FLOWER:',
      ...items.map(
        (it, i) =>
          `${i + 1}. ${it.bouquet.title} × ${it.quantity} — ${formatRub(it.bouquet.price * it.quantity)}`
      ),
      `Итого: ${formatRub(total)}`,
      note.trim() ? `Комментарий / открытка: ${note.trim()}` : '',
    ].filter(Boolean);
    return `https://t.me/${managerHandle}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  return (
    <div className="mf-overlay" role="dialog" aria-modal="true" aria-label="Корзина">
      <div className="mf-overlay__backdrop" onClick={onClose} />
      <aside className="mf-drawer">
        <div className="mf-drawer__head">
          <h2>Корзина</h2>
          <button type="button" className="mf-icon-close" onClick={onClose} aria-label="Закрыть корзину">
            <X size={20} />
          </button>
        </div>

        <div className="mf-drawer__body">
          {items.length === 0 ? (
            <div className="mf-drawer__empty">
              <p>В корзине пока нет букетов.</p>
              <span>Выберите букет на главной или в дуговой карусели.</span>
            </div>
          ) : (
            <ul className="mf-cart-list">
              {items.map(({ bouquet, quantity }) => (
                <li key={bouquet.id} className="mf-cart-item">
                  <img src={bouquet.image} alt={bouquet.title} className="mf-cart-item__img" />
                  <div className="mf-cart-item__info">
                    <div className="mf-cart-item__title">{bouquet.title}</div>
                    <div className="mf-cart-item__price">{formatRub(bouquet.price)}</div>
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
        </div>

        {items.length > 0 && (
          <div className="mf-drawer__foot">
            <div className="mf-city-toggle" role="group" aria-label="Город доставки">
              <button
                type="button"
                className={city === 'moscow' ? 'is-active' : ''}
                onClick={() => setCity('moscow')}
              >
                Москва и МО
              </button>
              <button
                type="button"
                className={city === 'mytishchi' ? 'is-active' : ''}
                onClick={() => setCity('mytishchi')}
              >
                Мытищи
              </button>
            </div>

            <input
              type="text"
              className="mf-input"
              placeholder="Адрес, время или текст открытки (необязательно)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />

            <div className="mf-drawer__total">
              <span>Итого</span>
              <strong>{formatRub(total)}</strong>
            </div>

            <div className="mf-drawer__actions">
              <a
                href={buildTelegramOrderUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="mf-btn-primary mf-btn-full"
              >
                <Send size={16} />
                <span>Оформить в Telegram</span>
              </a>
              <button type="button" className="mf-btn-ghost" onClick={onClear}>
                Очистить корзину
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
