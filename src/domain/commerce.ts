/** Contracts for the future service; these types do not provide persistence or access control. */
export type ProductVariant = {
  id: string;
  productId: string;
  color: string | null;
  size: string | null;
  priceMinor: number;
  stockQuantity: number;
  availability: "in_stock" | "out_of_stock" | "made_to_order";
};

export type ProductPhoto = {
  id: string;
  productId: string;
  url: string;
  position: number;
};

export type OrderStatus = "requested" | "in_conversation" | "confirmed" | "completed" | "cancelled";
export type PaymentStatus = "pending" | "partially_paid" | "paid";

export type OrderLineInput = {
  variantId: string;
  quantity: number;
};

export type OrderRequestInput = {
  customerName: string;
  customerPhone: string;
  deliveryAddress?: string;
  notes?: string;
  lines: OrderLineInput[];
  idempotencyKey: string;
};

export type CreatedOrderRequest = {
  id: string;
  reference: string;
  status: "requested";
  // Captured by the server from authoritative product data, never trusted from the browser.
  lines: Array<{ productName: string; variantLabel: string; quantity: number; unitPriceMinor: number }>;
  currency: string;
  totalMinor: number;
};

/** The backend implementation must validate public requests and authorize all administration operations. */
export interface CommerceService {
  createOrderRequest(input: OrderRequestInput): Promise<CreatedOrderRequest>;
}
