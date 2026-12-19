import { MessageCircle } from "lucide-react";
import type { Category, Product } from "../types/content";
import { currency } from "../domain/storefront";
import { buildProductMessage } from "../domain/whatsapp";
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

  return (
    <article className="product-card">
      <div className="product-image">
        <img
          src={product.imageUrl}
          alt={product.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={(event) => {
            event.currentTarget.dataset.failed = "true";
          }}
          onLoad={(event) => {
            if (event.currentTarget.naturalWidth === 0) {
              event.currentTarget.dataset.failed = "true";
            }
          }}
        />
        {product.featured && <span>Destacado</span>}
      </div>
      <div className="product-body">
        <div className="product-kicker">
          <p>{category?.name ?? "Joyería"}</p>
          <small>{product.stock > 0 ? `${product.stock} disp.` : "Encargo"}</small>
        </div>
        <h3>{product.name}</h3>
        <span>{product.description}</span>
        <dl className="product-specs">
          <div>
            <dt>Material</dt>
            <dd>{product.material}</dd>
          </div>
          <div>
            <dt>Precio</dt>
            <dd>{currency.format(product.price)}</dd>
          </div>
        </dl>
        <button className="cart-add" type="button" onClick={() => addToCart(product)}>Agregar a mi selección</button>
        <a href={`${whatsappUrl}?text=${message}`} target="_blank" rel="noreferrer">
          <MessageCircle size={18} aria-hidden="true" />
          Consultar
        </a>
      </div>
    </article>
  );
}

