import type { Product } from "../types/content";
export type Route = "/" | "/catalogo" | "/seleccion";
export type CartItem = { product: Product; quantity: number };
export const currency = new Intl.NumberFormat("es-NI", { style: "currency", currency: "USD" });

export function formatPrice(value: number, code = "USD"): string {
  try { return new Intl.NumberFormat("es-NI", { style: "currency", currency: code }).format(value); }
  catch { return `${code} ${value.toFixed(2)}`; }
}
export function minorUnitDivisor(code: string): number {
  try { return 10 ** (new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2); }
  catch { throw new Error("Moneda no compatible"); }
}
