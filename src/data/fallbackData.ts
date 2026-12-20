import type { BankInfo, Category, HomeCopy, Product, SocialLink, ThemeToken } from "../types/content";

export const fallbackCategories: Category[] = [
  {
    id: "anillos",
    name: "Anillos",
    description: "Piezas de compromiso, graduación y diseños a medida.",
    order: 1,
  },
  {
    id: "cadenas",
    name: "Cadenas",
    description: "Cadenas, dijes y conjuntos en oro y plata.",
    order: 2,
  },
  {
    id: "pulseras",
    name: "Pulseras",
    description: "Pulseras para dama, caballero y niño.",
    order: 3,
  },
  {
    id: "aretes",
    name: "Aretes",
    description: "Aretes clásicos, modernos y para regalo.",
    order: 4,
  },
];

export const fallbackProducts: Product[] = [];

export const fallbackHome: HomeCopy[] = [
  { key: "brand", value: "Joyería Rocha" },
  { key: "eyebrow", value: "Artesanos y orfebres en Granada, Nicaragua" },
  { key: "headline", value: "Creamos y recreamos la joya que tienes en mente" },
  {
    key: "subheadline",
    value:
      "Diseños personalizados, reparación y piezas especiales en oro, plata y acabados finos.",
  },
  { key: "whatsapp", value: "50581171182" },
  { key: "location", value: "Granada, Nicaragua" },
  { key: "instagram", value: "https://www.instagram.com/joyeria_rocha_/" },
  { key: "facebook", value: "https://www.facebook.com/profile.php?id=100046276812958&locale=es_LA" },
  {
    key: "hero_image",
    value: "/products/joyeria-rocha-01.webp",
  },
  { key: "banner_text", value: "Cotiza por WhatsApp y personaliza material, peso y grabado." },
];

export const fallbackTheme: ThemeToken[] = [
  { key: "primary", value: "#6e0b14" },
  { key: "accent", value: "#ae8a46" },
  { key: "ink", value: "#321c25" },
  { key: "background", value: "#f8f5f4" },
  { key: "surface", value: "#ffffff" },
];

export const fallbackSocials: SocialLink[] = [
  {
    platform: "Instagram",
    label: "@joyeria_rocha_",
    url: "https://www.instagram.com/joyeria_rocha_/",
  },
  {
    platform: "Facebook",
    label: "Facebook",
    url: "https://www.facebook.com/profile.php?id=100046276812958&locale=es_LA",
  },
  {
    platform: "WhatsApp",
    label: "Cotizar por WhatsApp",
    url: "https://wa.me/50581171182",
  },
];

export const fallbackBank: BankInfo[] = [
  {
    bank: "Banco por confirmar",
    accountName: "Joyería Rocha",
    accountNumber: "0000-0000-0000",
    currency: "NIO / USD",
    note: "Actualizar con datos reales antes de publicar.",
  },
];
