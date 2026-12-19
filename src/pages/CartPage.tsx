import type { CartItem, Route } from "../domain/storefront";
import { currency } from "../domain/storefront";
export function CartPage({ cart, setCart, navigate, whatsappUrl }: {
  cart: CartItem[];
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>;
  navigate: (route: Route) => void;
  whatsappUrl: string;
}) {
  const total = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const message = encodeURIComponent(["Hola Joyería Rocha, quisiera consultar estas piezas:", ...cart.map(({ product, quantity }) => `• ${product.name} × ${quantity} — ${currency.format(product.price * quantity)}`), `Total estimado: ${currency.format(total)}`, "¿Me confirman disponibilidad y opciones de pago?"].join("\n"));
  return (
    <section className="section cart-page">
      <p className="eyebrow">Tus piezas favoritas</p>
      <h1>Mi selección</h1>
      {cart.length === 0 ? <p>Tu selección está vacía.</p> : <>
        <div className="cart-list">
          {cart.map(({ product, quantity }) => <article key={product.id} className="cart-row">
            <img src={product.imageUrl} alt="" />
            <div><strong>{product.name}</strong><p>{currency.format(product.price)} · Cantidad: {quantity}</p></div>
            <div className="cart-controls">
              <button type="button" aria-label={`Quitar una unidad de ${product.name}`} onClick={() => setCart((items) => items.flatMap((item) => item.product.id !== product.id ? [item] : item.quantity > 1 ? [{ ...item, quantity: item.quantity - 1 }] : []))}>−</button>
              <button type="button" aria-label={`Agregar una unidad de ${product.name}`} onClick={() => setCart((items) => items.map((item) => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item))}>+</button>
            </div>
          </article>)}
        </div>
        <p><strong>Total estimado: {currency.format(total)}</strong></p>
        <p>Los precios y la disponibilidad se confirman con la tienda. Tu selección permanece en esta página mientras navegas.</p>
        <p>Puedes consultar esta selección directamente con la tienda; se abrirá WhatsApp para que revises y envíes el mensaje.</p>
        <a className="primary-action compact" href={`${whatsappUrl}?text=${message}`} target="_blank" rel="noreferrer">Consultar selección por WhatsApp ↗</a>
      </>}
      <button className="primary-action compact" type="button" onClick={() => navigate("/catalogo")}>Seguir viendo el catálogo</button>
    </section>
  );
}

