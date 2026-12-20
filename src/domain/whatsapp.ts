import type { Product, Category } from "../types/content";
import { formatPrice } from "./storefront";
import { normalize } from "./catalog";
const getLeadSource = () => {
  const params = new URLSearchParams(window.location.search);
  const utmSource = normalize(params.get("utm_source") ?? "");
  const referrer = normalize(document.referrer);

  if (utmSource.includes("facebook") || params.has("fbclid") || referrer.includes("facebook.com")) {
    return "Facebook";
  }

  if (
    utmSource.includes("instagram") ||
    utmSource.includes("ig") ||
    params.has("igsh") ||
    referrer.includes("instagram.com")
  ) {
    return "Instagram";
  }

  if (utmSource) return params.get("utm_source") ?? "campaña digital";

  return "web oficial de Joyería Rocha";
};

export const buildProductMessage = (product: Product, category?: Category) => {
  const source = getLeadSource();
  const originText = source === "web oficial de Joyería Rocha" ? `Vengo desde la ${source}.` : `Vengo desde ${source}.`;
  const imageUrl = product.imageUrl && !product.imageUrl.startsWith("blob:") ? new URL(product.imageUrl, window.location.origin).toString() : null;

  return encodeURIComponent(
    [
      "Hola Joyería Rocha, me gustaría cotizar esta pieza.",
      originText,
      "",
      `Producto: ${product.name}`,
      ...(product.variantLabel ? [`Variante: ${product.variantLabel}`] : []),
      `Categoría: ${category?.name ?? "Joyería"}`,
      ...(product.material ? [`Material: ${product.material}`] : []),
      `Precio visto en la web: ${product.inquiryOnly ? "Consultar precio" : formatPrice(product.price, product.currency)}`,
      `Disponibilidad: ${product.inquiryOnly ? "Consultar disponibilidad" : product.stock > 0 ? `${product.stock} disponibles` : product.madeToOrder === false ? "Agotado" : "Por encargo"}`,
      ...(imageUrl ? [`Foto: ${imageUrl}`] : []),
      "",
      "¿Me pueden confirmar disponibilidad, forma de pago y tiempo de entrega?",
      `Página: ${window.location.href}`,
    ].join("\n"),
  );
};

