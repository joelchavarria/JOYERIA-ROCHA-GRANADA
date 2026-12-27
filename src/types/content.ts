export type Category = {
  id: string;
  name: string;
  description: string;
  order: number;
};

export type Product = {
  id: string;
  productId?: string;
  variantId?: string;
  variantLabel?: string;
  color?: string | null;
  size?: string | null;
  currency?: string;
  madeToOrder?: boolean;
  /** Published presentation without a priced, active variant; never orderable. */
  inquiryOnly?: boolean;
  imageUrls?: string[];
  name: string;
  productCode?: string;
  categoryId: string;
  price: number;
  stock: number;
  material: string;
  featured: boolean;
  imageUrl: string;
  description: string;
};

export type HomeCopy = {
  key: string;
  value: string;
};

export type ThemeToken = {
  key: string;
  value: string;
};

export type SocialLink = {
  platform: string;
  label: string;
  url: string;
};

export type BankInfo = {
  bank: string;
  accountName: string;
  accountNumber: string;
  currency: string;
  note: string;
};

export type StoreData = {
  categories: Category[];
  products: Product[];
  home: Record<string, string>;
  theme: Record<string, string>;
  socials: SocialLink[];
  bank: BankInfo[];
  catalogError?: boolean;
};
