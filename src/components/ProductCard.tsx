import { useState } from "react";
import { MessageCircle } from "lucide-react";
import type { Category, Product } from "../types/content";
import { formatPrice } from "../domain/storefront";
import { buildProductMessage } from "../domain/whatsapp";
import { canAddToSelection } from "../domain/productAvailability";
export function ProductCard({
  product,
  category,
  whatsappUrl,
  addToCart,
}: {
  product: Product;
  category?: Category;
  whatsappUrl: string;
  addToCart: (product: Product) => void;
}) {
  const message = buildProductMessage(product, category);
  const [imageIndex, setImageIndex] = useState(0);
  const images = product.imageUrls?.length ? product.imageUrls : product.imageUrl ? [product.imageUrl] : [];

  return (
    <article className="product-card">
      <div className="product-image">
        {images.length > 0 ? <img
          src={images[imageIndex]}
          alt={product.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(event) => {
            event.currentTarget.dataset.failed = "true";
          }}
          onLoad={(event) => {
            if (event.currentTarget.naturalWidth === 0) {
              event.currentTarget.dataset.failed = "true";
            } else {
              delete event.currentTarget.dataset.failed;
            }
          }}
        /> : <div role="img" aria-label={`Sin foto disponible para ${product.name}`} />}
        {product.featured && <span>Destacado</span>}
        {images.length > 1 && <div className="product-gallery-controls" aria-label="Fotos del producto">{images.map((url, index) => <button key={url} type="button" aria-label={`Ver foto ${index + 1}`} aria-pressed={index === imageIndex} onClick={() => setImageIndex(index)}>{index + 1}</button>)}</div>}
      </div>
      <div className="product-body">
        <div className="product-kicker">
          <p>{category?.name ?? "Joyería"}</p>
          <small>{product.inquiryOnly ? "Consultar disponibilidad" : product.stock > 0 ? `${product.stock} disp.` : product.madeToOrder !== false ? "Por encargo" : "Agotado"}</small>
        </div>
        <h3>{product.name}</h3>
        {product.variantLabel && <small className="variant-label">{product.variantLabel}</small>}
        <span>{product.description}</span>
        <dl className="product-specs">
          {product.material && <div>
            <dt>Material</dt>
            <dd>{product.material}</dd>
          </div>}
          <div>
            <dt>Precio</dt>
            <dd>{product.inquiryOnly ? "Consultar precio" : formatPrice(product.price, product.currency)}</dd>
          </div>
        </dl>
        {!product.inquiryOnly && <button className="cart-add" type="button" disabled={!canAddToSelection(product)} onClick={() => addToCart(product)}>Agregar a mi selección</button>}
        {whatsappUrl && <a href={`${whatsappUrl}?text=${message}`} target="_blank" rel="noreferrer">
          <MessageCircle size={18} aria-hidden="true" />
          Consultar
        </a>}
      </div>
    </article>
  );
}

