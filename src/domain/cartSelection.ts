import type { Product } from "../types/content";
import type { CartItem } from "./storefront";

export const CART_STORAGE_KEY = "joyeria-rocha-cart-v1";
export type StoredCartLine = { id: string; quantity: number };
export const MAX_CART_LINES = 50;

export function selectionLimit(product: Product): number {
  if (product.inquiryOnly) return 0;
  if (product.madeToOrder === true) return 999;
  return Number.isFinite(product.stock) ? Math.min(999, Math.max(0, Math.floor(product.stock))) : 0;
}

export function remainingSelectionQuantity(product: Product, cart: CartItem[]): number {
  if (!cart.some(item => item.product.id === product.id) && cart.length >= MAX_CART_LINES) return 0;
  const selected = cart.filter(item => item.product.id === product.id).reduce((sum, item) => sum + item.quantity, 0);
  return Math.max(0, selectionLimit(product) - selected);
}

export function readStoredCart(storage: Pick<Storage, "getItem">): StoredCartLine[] {
  try {
    const raw = storage.getItem(CART_STORAGE_KEY);
    if (!raw || raw.length > 50000) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((line): line is StoredCartLine => !!line && typeof line === "object"
      && typeof line.id === "string" && line.id.length > 0 && line.id.length <= 200
      && Number.isSafeInteger(line.quantity) && line.quantity > 0 && line.quantity <= 999)
      .slice(0, MAX_CART_LINES).map(({ id, quantity }) => ({ id, quantity }));
  } catch { return []; }
}

/** Restore only identifiers against today's catalog; old prices/images are never trusted. */
export function hydrateCart(lines: StoredCartLine[], products: Product[]): CartItem[] {
  const catalog = new Map(products.map(product => [product.id, product]));
  const selected = new Map<string, CartItem>();
  for (const line of lines) {
    const product = catalog.get(line.id);
    if (!product || !Number.isSafeInteger(line.quantity) || line.quantity <= 0) continue;
    const limit = selectionLimit(product);
    if (limit < 1 || (!selected.has(product.id) && selected.size >= MAX_CART_LINES)) continue;
    const quantity = Math.min(limit, (selected.get(product.id)?.quantity ?? 0) + line.quantity);
    selected.set(product.id, { product, quantity });
  }
  return [...selected.values()];
}

export function cartReferences(cart: CartItem[]): StoredCartLine[] {
  return cart.map(({ product, quantity }) => ({ id: product.id, quantity }));
}

export function persistCart(storage: Pick<Storage, "setItem" | "removeItem">, cart: CartItem[]): void {
  try {
    if (cart.length === 0) storage.removeItem(CART_STORAGE_KEY);
    else storage.setItem(CART_STORAGE_KEY, JSON.stringify(cartReferences(cart)));
  } catch { /* Private browsing or disabled storage still allows a cart in this tab. */ }
}

export function addSelection(cart: CartItem[], product: Product, quantity = 1): CartItem[] {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999 || selectionLimit(product) === 0) return cart;
  const existing = cart.find(item => item.product.id === product.id);
  if (!existing && cart.length >= MAX_CART_LINES) return cart;
  const nextQuantity = Math.min(selectionLimit(product), (existing?.quantity ?? 0) + quantity);
  return existing
    ? cart.map(item => item.product.id === product.id ? { product, quantity: nextQuantity } : item)
    : [...cart, { product, quantity: nextQuantity }];
}
