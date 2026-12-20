import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { Product } from "../types/content";
import type { CartItem } from "../domain/storefront";
import { addSelection, cartReferences, hydrateCart, persistCart, readStoredCart, type StoredCartLine } from "../domain/cartSelection";

function initialReferences(): StoredCartLine[] {
  try { return readStoredCart(window.localStorage); } catch { return []; }
}

export function useSelection(products?: Product[]) {
  const [references, setReferences] = useState<StoredCartLine[]>(initialReferences);
  const cart = useMemo(() => products ? hydrateCart(references, products) : [], [references, products]);
  useEffect(() => {
    // No writes until a successful catalog load: an offline visit must not erase the cart.
    if (!products) return;
    try { persistCart(window.localStorage, cart); } catch { /* Storage can be disabled. */ }
    const next = cartReferences(cart);
    if (JSON.stringify(next) !== JSON.stringify(references)) setReferences(next);
  }, [cart, products, references]);

  const setCart: Dispatch<SetStateAction<CartItem[]>> = useCallback(update => {
    if (!products) return;
    setReferences(current => {
      const hydrated = hydrateCart(current, products);
      const next = typeof update === "function" ? update(hydrated) : update;
      return cartReferences(hydrateCart(cartReferences(next), products));
    });
  }, [products]);

  const addToCart = useCallback((product: Product, quantity = 1) => {
    // Resolve again against the current catalog, including price, stock and inquiry status.
    const currentProduct = products?.find(item => item.id === product.id);
    if (!currentProduct) return;
    setCart(items => addSelection(items, currentProduct, quantity));
  }, [products, setCart]);
  return { cart, setCart, addToCart };
}
