import {
  fallbackBank,
  fallbackCategories,
  fallbackHome,
  fallbackProducts,
  fallbackSocials,
  fallbackTheme,
} from "../data/fallbackData";
import type { BankInfo, Category, HomeCopy, Product, SocialLink, StoreData, ThemeToken } from "../types/content";
import { loadSupabaseCatalog } from "./supabaseCatalog";
import { csvBoolean, csvNumber, csvText, loadCsv } from "../lib/csv";
import { withoutUnmanagedContact } from "../domain/publicContact";

const env = import.meta.env;

const toRecord = (rows: Array<{ key: string; value: string }>) =>
  rows.reduce<Record<string, string>>((acc, row) => {
    acc[row.key] = row.value;
    return acc;
  }, {});

async function loadCsvStoreData(): Promise<StoreData> {
  const [categories, products, homeRows, themeRows, socials, bank] = await Promise.all([
    loadCsv<Category>(env.VITE_CATEGORIES_CSV_URL, fallbackCategories, (row) => ({
      id: csvText(row.id),
      name: csvText(row.name),
      description: csvText(row.description),
      order: csvNumber(row.order),
    })),
    loadCsv<Product>(env.VITE_PRODUCTS_CSV_URL, fallbackProducts, (row) => ({
      id: csvText(row.id),
      name: csvText(row.name),
      categoryId: csvText(row.categoryId),
      price: csvNumber(row.price),
      stock: csvNumber(row.stock),
      material: csvText(row.material),
      featured: csvBoolean(row.featured),
      imageUrl: csvText(row.imageUrl),
      description: csvText(row.description),
    })),
    loadCsv<HomeCopy>(env.VITE_HOME_CSV_URL, fallbackHome, (row) => ({
      key: csvText(row.key),
      value: csvText(row.value),
    })),
    loadCsv<ThemeToken>(env.VITE_THEME_CSV_URL, fallbackTheme, (row) => ({
      key: csvText(row.key),
      value: csvText(row.value),
    })),
    loadCsv<SocialLink>(env.VITE_SOCIALS_CSV_URL, fallbackSocials, (row) => ({
      platform: csvText(row.platform),
      label: csvText(row.label),
      url: csvText(row.url),
    })),
    loadCsv<BankInfo>(env.VITE_BANK_CSV_URL, fallbackBank, (row) => ({
      bank: csvText(row.bank),
      accountName: csvText(row.accountName),
      accountNumber: csvText(row.accountNumber),
      currency: csvText(row.currency),
      note: csvText(row.note),
    })),
  ]);

  return {
    categories: categories.sort((a, b) => a.order - b.order),
    products,
    home: toRecord(homeRows),
    theme: toRecord(themeRows),
    socials,
    bank,
  };
}

/** If Supabase is configured, never silently substitute CSV inventory on failure. */
export async function loadStoreData(): Promise<StoreData> {
  const base = await loadCsvStoreData();
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url && !key) return base;
  // CSV and fallback contacts must never survive a switch to managed Supabase.
  const safeBase = withoutUnmanagedContact(base);
  if (!url || !key) return { ...safeBase, products: [], categories: [], catalogError: true };
  try {
    const catalog = await loadSupabaseCatalog(url, key);
    return { ...safeBase, categories: catalog.categories, products: catalog.products, home: { ...safeBase.home, whatsapp: catalog.contact, location: catalog.address } };
  } catch {
    return { ...safeBase, products: [], categories: [], catalogError: true };
  }
}
