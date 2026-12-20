import { ArrowUpRight } from "lucide-react";
import type { Category, Product } from "../types/content";
import { formatPrice } from "../domain/storefront";
import "./product-detail.css";

export function ProductCard({ product, variants, category, onOpen }: {
  product: Product;
  variants: Product[];
  category?: Category;
  onOpen: () => void;
}) {
  const image = product.imageUrls?.[0] || product.imageUrl;
  const priced = variants.filter(variant => !variant.inquiryOnly);
  const sameCurrency = new Set(priced.map(variant => variant.currency ?? "USD")).size === 1;
  const minimum = sameCurrency ? Math.min(...priced.map(variant => variant.price)) : product.price;
  const differentPrices = sameCurrency && priced.some(variant => variant.price !== minimum);
  const priceLabel = product.inquiryOnly ? "Consultar precio"
    : sameCurrency ? `${differentPrices ? "Desde " : ""}${formatPrice(minimum, priced[0]?.currency)}`
      : "Ver precios y opciones";
  const availability = product.inquiryOnly ? "Disponibilidad por consultar"
    : variants.some(variant => variant.stock > 0) ? "Disponible"
      : variants.some(variant => variant.madeToOrder === true) ? "Por encargo" : "Agotado";
  return <article className="product-card product-summary">
    <button className="product-image product-summary-photo" type="button" onClick={onOpen} aria-label={`Ver detalles de ${product.name}`}>
      {image ? <img src={image} alt={product.name} loading="lazy" referrerPolicy="no-referrer" onError={event => { event.currentTarget.dataset.failed = "true"; }} /> : <div role="img" aria-label={`Sin foto disponible para ${product.name}`} />}
      {product.featured && <span>Destacado</span>}
    </button>
    <div className="product-body">
      <p className="product-summary-category">{category?.name ?? "Joyería"}</p>
      <h3><button type="button" onClick={onOpen}>{product.name}</button></h3>
      <p className="product-summary-price">{priceLabel}</p>
      <p className="product-summary-stock">{availability}{variants.length > 1 ? ` · ${variants.length} opciones` : ""}</p>
      <button className="product-summary-details" type="button" onClick={onOpen}>Ver detalles <ArrowUpRight size={17} aria-hidden="true" /></button>
    </div>
  </article>;
}
