import { useState } from "react";
import type { Product } from "../types/content";
import type { CartItem } from "../domain/storefront";
export function useSelection() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const addToCart = (product: Product) => setCart(items => {
    const existing = items.find(item => item.product.id === product.id);
    return existing ? items.map(item => item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item) : [...items, { product, quantity: 1 }];
  });
  return { cart, setCart, addToCart };
}
