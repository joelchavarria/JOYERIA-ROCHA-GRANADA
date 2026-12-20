import type { Product } from "../types/content";

/** Keep the first matching variant as the card representative without hiding its siblings in details. */
export function groupCatalogProducts(products: Product[]): Map<string, Product[]> {
  const groups = new Map<string, Product[]>();
  for (const product of products) {
    const key = product.productId ?? product.id;
    const variants = groups.get(key);
    if (variants) variants.push(product);
    else groups.set(key, [product]);
  }
  return groups;
}
