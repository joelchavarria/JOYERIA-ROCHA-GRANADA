import { useEffect, useId, useRef, useState } from "react";
import { Check, MessageCircle, Minus, Plus, ShoppingBag, X } from "lucide-react";
import type { Category, Product } from "../types/content";
import type { CartItem } from "../domain/storefront";
import { formatPrice } from "../domain/storefront";
import { buildProductMessage } from "../domain/whatsapp";
import { MAX_CART_LINES, remainingSelectionQuantity, selectionLimit } from "../domain/cartSelection";
import "./product-detail.css";

type Props = {
  product: Product;
  variants: Product[];
  category?: Category;
  cart: CartItem[];
  whatsappUrl: string;
  addToCart: (product: Product, quantity?: number) => void;
  onClose: () => void;
  onViewCart: () => void;
};
const valueOf = (value: string | null | undefined) => value ?? "";

export function ProductDetailModal({ product, variants, category, cart, whatsappUrl, addToCart, onClose, onViewCart }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [selectedId, setSelectedId] = useState(product.id);
  const [imageIndex, setImageIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState("");
  const selected = variants.find(variant => variant.id === selectedId) ?? product;
  const images = selected.imageUrls?.length ? selected.imageUrls : selected.imageUrl ? [selected.imageUrl] : [];
  const inCart = cart.find(item => item.product.id === selected.id)?.quantity ?? 0;
  const remaining = remainingSelectionQuantity(selected, cart);
  const cartIsFull = cart.length >= MAX_CART_LINES && !cart.some(item => item.product.id === selected.id);
  const allowedQuantity = Math.min(quantity, remaining);
  const colors = [...new Set(variants.map(variant => valueOf(variant.color)))];
  const matchingColor = variants.filter(variant => valueOf(variant.color) === valueOf(selected.color));
  const sizes = [...new Set(matchingColor.map(variant => valueOf(variant.size)))];
  const hasColor = colors.some(Boolean);
  const hasSize = variants.some(variant => variant.size);
  const selectable = !selected.inquiryOnly && remaining > 0;

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    return () => {
      if (element.open) element.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  function choose(variant: Product | undefined) {
    if (!variant) return;
    setSelectedId(variant.id);
    setQuantity(1);
    setAdded("");
  }
  function chooseColor(color: string) {
    const candidates = variants.filter(variant => valueOf(variant.color) === color);
    choose(candidates.find(variant => valueOf(variant.size) === valueOf(selected.size))
      ?? candidates.find(variant => selectionLimit(variant) > 0) ?? candidates[0]);
  }
  function submit() {
    if (!selectable || allowedQuantity < 1) return;
    addToCart(selected, allowedQuantity);
    setAdded(`${allowedQuantity === 1 ? "Se agregó 1 pieza" : `Se agregaron ${allowedQuantity} piezas`} al carrito.`);
    setQuantity(1);
  }

  return <dialog ref={dialog} className="product-detail" aria-labelledby={titleId} onClose={event => { if (!event.currentTarget.open) onClose(); }} onClick={event => {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) event.currentTarget.close();
  }}>
    <div className="product-detail-topbar"><button className="product-detail-close" type="button" aria-label="Cerrar detalles" autoFocus onClick={() => dialog.current?.close()}><X size={21} aria-hidden="true" /></button></div>
    <div className="product-detail-layout">
      <div className="product-detail-gallery">
        <div className="product-detail-image">
          {images.length ? <img src={images[Math.min(imageIndex, images.length - 1)]} alt={`${selected.name}${images.length > 1 ? ` · foto ${imageIndex + 1}` : ""}`} /> : <p>Foto no disponible</p>}
        </div>
        {images.length > 1 && <div className="product-detail-thumbnails" aria-label="Fotos del producto">{images.map((image, index) => <button type="button" key={image} aria-label={`Ver foto ${index + 1}`} aria-pressed={index === imageIndex} onClick={() => setImageIndex(index)}><img src={image} alt="" /></button>)}</div>}
      </div>
      <div className="product-detail-info">
        <p className="product-detail-category">{category?.name ?? "Joyería"}</p>
        <h2 id={titleId}>{selected.name}</h2>
        <p className="product-detail-price">{selected.inquiryOnly ? "Consultar precio" : formatPrice(selected.price, selected.currency)}</p>
        <p className="product-detail-description">{selected.description}</p>
        {selected.material && <p className="product-detail-material"><strong>Material</strong> {selected.material}</p>}
        {selected.inquiryOnly ? <p className="product-detail-notice">Consulta con la tienda el precio, los detalles y la disponibilidad de esta pieza.</p> : <>
          <div className="product-detail-options">
            {hasColor && <label>Color<select value={valueOf(selected.color)} onChange={event => chooseColor(event.target.value)}>{colors.map(color => <option key={color} value={color}>{color || "Sin color"}{variants.filter(variant => valueOf(variant.color) === color).every(variant => selectionLimit(variant) === 0) ? " · Agotado" : ""}</option>)}</select></label>}
            {hasSize && <label>Talla<select value={valueOf(selected.size)} onChange={event => choose(matchingColor.find(variant => valueOf(variant.size) === event.target.value))}>{sizes.map(size => <option key={size} value={size}>{size || "Sin talla"}{matchingColor.filter(variant => valueOf(variant.size) === size).every(variant => selectionLimit(variant) === 0) ? " · Agotado" : ""}</option>)}</select></label>}
          </div>
          <p className="product-detail-availability">{selected.stock > 0 ? `${selected.stock} ${selected.stock === 1 ? "unidad disponible" : "unidades disponibles"}` : selected.madeToOrder === true ? "Disponible por encargo" : "Esta opción está agotada"}{inCart > 0 ? ` · ${inCart} en tu carrito` : ""}</p>
          <div className="product-detail-quantity">
            <label htmlFor={`${titleId}-quantity`}>Cantidad</label>
            <div>
              <button type="button" aria-label="Disminuir cantidad" disabled={!selectable || quantity <= 1} onClick={() => setQuantity(current => Math.max(1, current - 1))}><Minus size={17} aria-hidden="true" /></button>
              <input id={`${titleId}-quantity`} type="number" inputMode="numeric" min={1} max={Math.max(1, remaining)} step={1} disabled={!selectable} value={selectable ? allowedQuantity : 1} onChange={event => setQuantity(Math.min(Math.max(1, Math.trunc(Number(event.target.value)) || 1), Math.max(1, remaining)))} />
              <button type="button" aria-label="Aumentar cantidad" disabled={!selectable || quantity >= remaining} onClick={() => setQuantity(current => Math.min(remaining, current + 1))}><Plus size={17} aria-hidden="true" /></button>
            </div>
          </div>
          {cartIsFull && <p className="product-detail-notice">Tu carrito admite hasta {MAX_CART_LINES} variantes. Quita alguna para agregar otra.</p>}
          <button className="product-detail-add" type="button" disabled={!selectable} onClick={submit}><ShoppingBag size={18} aria-hidden="true" />{cartIsFull ? "Carrito completo" : remaining === 0 && inCart > 0 ? "Ya tienes las unidades disponibles" : "Agregar al carrito"}</button>
        </>}
        <div className="product-detail-feedback" role="status" aria-live="polite">{added && <><Check size={17} aria-hidden="true" />{added}</>}</div>
        {cart.length > 0 && <button className="product-detail-cart" type="button" onClick={onViewCart}>Ver carrito</button>}
        {whatsappUrl && <a className="product-detail-contact" href={`${whatsappUrl}?text=${buildProductMessage(selected, category)}`} target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden="true" /> Consultar esta pieza</a>}
      </div>
    </div>
  </dialog>;
}
