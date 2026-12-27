import { useState } from 'react';
import { AnimatePresence, useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import type { CartItem, Route } from '../domain/storefront';
import { OrderForm, hasOrderAttempt, orderConfigured } from '../order/OrderForm';
import { selectionLimit } from '../domain/cartSelection';
function money(amount: number, currency: string) { try { return new Intl.NumberFormat('es-NI', { style: 'currency', currency }).format(amount); } catch { return `${currency} ${amount.toFixed(2)}`; } }
export function CartPage({ cart, setCart, navigate, whatsappUrl, catalogUnavailable = false }: {
  cart: CartItem[];
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
  navigate: (route: Route) => void;
  whatsappUrl: string;
  catalogUnavailable?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const [locked, setLocked] = useState(hasOrderAttempt);
  const totals = new Map<string, number>();
  cart.forEach(({ product, quantity }) => { const code = product.currency ?? 'USD'; totals.set(code, (totals.get(code) ?? 0) + product.price * quantity); });
  const totalText = Array.from(totals, ([code, amount]) => money(amount, code)).join(' + ');
  const message = encodeURIComponent(['*CONSULTA DE PRODUCTOS*', 'Hola Joyería Rocha 👋', '', '*DETALLE*', ...cart.flatMap(({ product, quantity }, index) => [`${index + 1}. ${product.name}`, ...(product.variantLabel ? [`   Variante: ${product.variantLabel}`] : []), `   Cantidad: ${quantity} · Precio: ${money(product.price * quantity, product.currency ?? 'USD')}`]), '', `*TOTAL ESTIMADO:* ${totalText}`, '', '¿Podrían confirmar disponibilidad y opciones de pago?'].join('\n'));
  const canRequest = orderConfigured && cart.length > 0 && cart.every(item => !!item.product.variantId);
  const displayForm = canRequest || (orderConfigured && hasOrderAttempt());
  return <section className="section cart-page"><p className="eyebrow">Tus piezas favoritas</p><h1>Mi carrito</h1>
    {catalogUnavailable ? <div role="status"><p>No pudimos cargar tu carrito. Tu selección guardada se conserva; vuelve a intentarlo.</p><button className="primary-action compact" type="button" onClick={() => window.location.reload()}>Volver a intentar</button></div> : null}
    <div className="cart-list"><AnimatePresence initial={false}>{!catalogUnavailable && cart.length === 0 && <m.p key="empty-cart" initial={false} animate={{ opacity: 1 }}>Tu carrito está vacío.</m.p>}{(!catalogUnavailable ? cart : []).map(({ product, quantity }) => <m.article key={product.id} className="cart-row" initial={reducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reducedMotion ? undefined : { opacity: 0, scale: 0.98 }} transition={{ duration: reducedMotion ? 0 : 0.18 }}>
      <img src={product.imageUrl} alt="" /><div><strong>{product.name}</strong>{product.variantLabel && <p>{product.variantLabel}</p>}<p>{money(product.price, product.currency ?? 'USD')} · Cantidad: <m.span key={quantity} initial={reducedMotion ? false : { opacity: 0.5 }} animate={{ opacity: 1 }} transition={{ duration: reducedMotion ? 0 : 0.16 }}>{quantity}</m.span></p></div><div className="cart-controls">
        <button type="button" disabled={locked} aria-label={`Quitar una unidad de ${product.name}`} onClick={() => setCart(items => items.flatMap(item => item.product.id !== product.id ? [item] : item.quantity > 1 ? [{ ...item, quantity: item.quantity - 1 }] : []))}>−</button>
        <button type="button" disabled={locked || quantity >= selectionLimit(product)} aria-label={`Agregar una unidad de ${product.name}`} onClick={() => setCart(items => items.map(item => item.product.id === product.id ? { ...item, quantity: Math.min(selectionLimit(item.product), item.quantity + 1) } : item))}>+</button>
        <button className="cart-remove" type="button" disabled={locked} aria-label={`Quitar ${product.name}${product.variantLabel ? ` · ${product.variantLabel}` : ''} del carrito`} onClick={() => setCart(items => items.filter(item => item.product.id !== product.id))}>Quitar</button>
      </div></m.article>)}</AnimatePresence></div>
    {!catalogUnavailable && cart.length > 0 && <><p role="status" aria-live="polite"><m.strong key={totalText} initial={reducedMotion ? false : { opacity: 0.6 }} animate={{ opacity: 1 }} transition={{ duration: reducedMotion ? 0 : 0.18 }}>Total estimado: {totalText}</m.strong></p><p>Los precios y la disponibilidad se confirman con la tienda.</p>
      {!displayForm && whatsappUrl && <><p>Puedes consultar estas piezas directamente con la tienda; se abrirá WhatsApp para que revises y envíes el mensaje.</p><a className="primary-action compact" href={`${whatsappUrl}?text=${message}`} target="_blank" rel="noreferrer">Consultar carrito por WhatsApp ↗</a></>}
    </>}
    {displayForm && <OrderForm cart={cart} whatsappUrl={whatsappUrl} onLock={setLocked} onOrderSaved={() => setCart([])} />}
    <button className="primary-action compact" type="button" onClick={() => navigate('/catalogo')}>Seguir viendo el catálogo</button>
  </section>;
}
