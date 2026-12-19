import type { Product } from "../types/content";
export type Route = "/" | "/catalogo" | "/seleccion";
export type CartItem = { product: Product; quantity: number };
export const currency = new Intl.NumberFormat("es-NI", { style: "currency", currency: "USD" });
