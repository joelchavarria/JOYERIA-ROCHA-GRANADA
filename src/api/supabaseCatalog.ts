import { createClient } from "@supabase/supabase-js";
import type { Category, Product } from "../types/content";
import { minorUnitDivisor } from "../domain/storefront";
import { publicStoreAddress, whatsappUrl } from "../domain/publicContact";

type CategoryRow = { id: string; name: string; sort_order: number };
type ProductRow = { id: string; name: string; product_code: string | null; category_id: string | null; description: string; material: string | null; featured: boolean };
type VariantRow = { id: string; product_id: string; color: string | null; size: string | null; price_minor: number; currency: string; stock_quantity: number; made_to_order: boolean };
type PhotoRow = { product_id: string; storage_path: string; position: number };

/** Anonymous client: never inherit an administrator's browser session. */
export async function loadSupabaseCatalog(url: string, publicKey: string): Promise<{ categories: Category[]; products: Product[]; contact: string; address: string }> {
  const endpoint = new URL(url);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
  if ((endpoint.protocol !== "https:" && !(local && endpoint.protocol === "http:")) || endpoint.username || endpoint.password) {
    throw new Error("La URL de Supabase debe usar HTTPS");
  }
  if (publicKey.startsWith("sb_secret_")) throw new Error("Se requiere una clave publicable");
  const client = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: `rocha-public-${crypto.randomUUID()}` } });
  const [categories, products, variants, photos, contact, address] = await Promise.all([
    client.from("categories").select("id,name,sort_order").order("sort_order"),
    client.from("products").select("id,name,product_code,category_id,description,material,featured").eq("status", "published"),
    client.from("product_variants").select("id,product_id,color,size,price_minor,currency,stock_quantity,made_to_order").eq("active", true),
    client.from("product_photos").select("product_id,storage_path,position").order("position"),
    client.rpc("public_whatsapp"),
    client.rpc("public_store_address"),
  ]);
  const failure = [categories, products, variants, photos].find(response => response.error);
  if (failure?.error) throw new Error("No fue posible cargar el catálogo.");

  for (const variant of (variants.data ?? []) as VariantRow[]) {
    if (!Number.isSafeInteger(variant.price_minor)) throw new Error("Precio fuera del rango admitido");
    minorUnitDivisor(variant.currency);
  }

  const photoUrls = new Map<string, string[]>();
  await Promise.all(((photos.data ?? []) as PhotoRow[]).map(async photo => {
    const { data, error } = await client.storage.from("product-photos").download(photo.storage_path);
    if (!error && data) return { photo, data };
    return null;
  })).then(results => {
    // Promise.all preserves the database's position order even when downloads finish out of order.
    for (const result of results) if (result) {
      const urls = photoUrls.get(result.photo.product_id) ?? [];
      urls.push(URL.createObjectURL(result.data));
      photoUrls.set(result.photo.product_id, urls);
    }
  });
  const productMap = new Map(((products.data ?? []) as ProductRow[]).map(product => [product.id, product]));
  const output: Product[] = [];
  const withActiveVariants = new Set<string>();
  for (const variant of (variants.data ?? []) as VariantRow[]) {
    const product = productMap.get(variant.product_id);
    if (!product) continue;
    withActiveVariants.add(product.id);
    const variantLabel = [variant.color, variant.size ? `Talla ${variant.size}` : null].filter(Boolean).join(" · ");
    const images = photoUrls.get(product.id) ?? [];
    output.push({ id: variant.id, productId: product.id, variantId: variant.id, variantLabel, color: variant.color, size: variant.size, name: product.name, productCode: product.product_code ?? undefined, categoryId: product.category_id ?? "", price: variant.price_minor / minorUnitDivisor(variant.currency), currency: variant.currency, stock: variant.stock_quantity, madeToOrder: variant.made_to_order, material: product.material ?? "", featured: product.featured, imageUrl: images[0] ?? "", imageUrls: images, description: product.description });
  }
  for (const product of productMap.values()) {
    if (withActiveVariants.has(product.id)) continue;
    const images = photoUrls.get(product.id) ?? [];
    // Numeric placeholders keep the legacy catalog shape. inquiryOnly prevents
    // displaying these values, filtering them as prices/stock, or placing orders.
    output.push({ id: product.id, productId: product.id, color: null, size: null, inquiryOnly: true, name: product.name, productCode: product.product_code ?? undefined, categoryId: product.category_id ?? "", price: 0, stock: 0, madeToOrder: false, material: product.material ?? "", featured: product.featured, imageUrl: images[0] ?? "", imageUrls: images, description: product.description });
  }
  // Release any downloaded objects that no longer belong to a visible product.
  const shown = new Set(output.flatMap(product => product.imageUrls ?? []));
  for (const urls of photoUrls.values()) for (const image of urls) if (!shown.has(image)) URL.revokeObjectURL(image);
  return { categories: ((categories.data ?? []) as CategoryRow[]).map(category => ({ id: category.id, name: category.name, description: "", order: category.sort_order })), products: output, contact: contact.error ? "" : whatsappUrl(contact.data).replace("https://wa.me/", ""), address: address.error ? "" : publicStoreAddress(address.data) };
}
