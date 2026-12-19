import { useState } from 'react';
import type { CartItem, Route } from '../domain/storefront';
import { OrderForm, hasOrderAttempt, orderConfigured } from '../order/OrderForm';
function money(amount: number, currency: string) { try { return new Intl.NumberFormat('es-NI', { style: 'currency', currency }).format(amount); } catch { return `${currency} ${amount.toFixed(2)}`; } }
export function CartPage({ cart, setCart, navigate, whatsappUrl }: {
  cart: CartItem[];
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
  navigate: (route: Route) => void;
  whatsappUrl: string;
}) {
  const [locked, setLocked] = useState(false);
  const totals = new Map<string, number>();
  cart.forEach(({ product, quantity }) => { const code = product.currency ?? 'USD'; totals.set(code, (totals.get(code) ?? 0) + product.price * quantity); });
  const totalText = Array.from(totals, ([code, amount]) => money(amount, code)).join(' + ');
  const message = encodeURIComponent(['Hola Joyería Rocha, quisiera consultar estas piezas:', ...cart.map(({ product, quantity }) => `• ${product.name}${product.variantLabel ? ` (${product.variantLabel})` : ''} × ${quantity} — ${money(product.price * quantity, product.currency ?? 'USD')}`), `Total estimado: ${totalText}`, '¿Me confirman disponibilidad y opciones de pago?'].join('\n'));
  const canRequest = orderConfigured && cart.length > 0 && cart.every(item => !!item.product.variantId);
  const displayForm = canRequest || (orderConfigured && hasOrderAttempt());
  return <section className="section cart-page"><p className="eyebrow">Tus piezas favoritas</p><h1>Mi selección</h1>
    {cart.length === 0 ? <p>Tu selección está vacía.</p> : <><div className="cart-list">{cart.map(({ product, quantity }) => <article key={product.id} className="cart-row">
      <img src={product.imageUrl} alt="" /><div><strong>{product.name}</strong>{product.variantLabel && <p>{product.variantLabel}</p>}<p>{money(product.price, product.currency ?? 'USD')} · Cantidad: {quantity}</p></div><div className="cart-controls">
        <button type="button" disabled={locked} aria-label={`Quitar una unidad de ${product.name}`} onClick={() => setCart(items => items.flatMap(item => item.product.id !== product.id ? [item] : item.quantity > 1 ? [{ ...item, quantity: item.quantity - 1 }] : []))}>−</button>
        <button type="button" disabled={locked} aria-label={`Agregar una unidad de ${product.name}`} onClick={() => setCart(items => items.map(item => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item))}>+</button>
      </div></article>)}</div><p><strong>Total estimado: {totalText}</strong></p><p>Los precios y la disponibilidad se confirman con la tienda.</p>
      {!displayForm && whatsappUrl && <><p>Puedes consultar esta selección directamente con la tienda; se abrirá WhatsApp para que revises y envíes el mensaje.</p><a className="primary-action compact" href={`${whatsappUrl}?text=${message}`} target="_blank" rel="noreferrer">Consultar selección por WhatsApp ↗</a></>}
    </>}
    {displayForm && <OrderForm cart={cart} whatsappUrl={whatsappUrl} onLock={setLocked} />}
    <button className="primary-action compact" type="button" onClick={() => navigate('/catalogo')}>Seguir viendo el catálogo</button>
  </section>;
}
