import type { Product } from "../types/content";

export function canAddToSelection(product: Product): boolean {
  return !product.inquiryOnly && (product.stock > 0 || product.madeToOrder !== false);
}

export function matchesAvailability(product: Product, availability: string): boolean {
  if (availability === "todos") return true;
  if (availability === "consulta") return product.inquiryOnly === true;
  if (product.inquiryOnly) return false;
  return availability === "disponible"
    ? product.stock > 0
    : product.stock <= 0 && product.madeToOrder !== false;
}

export function matchesPriceLimit(product: Product, maximum: number | null): boolean {
  if (maximum === null) return true;
  return !product.inquiryOnly && product.price <= maximum;
}

/** Unpriced pieces follow priced variants in either price ordering. */
export function compareProductPrices(a: Product, b: Product, descending: boolean): number {
  if (a.inquiryOnly || b.inquiryOnly) return Number(!!a.inquiryOnly) - Number(!!b.inquiryOnly);
  return descending ? b.price - a.price : a.price - b.price;
}
