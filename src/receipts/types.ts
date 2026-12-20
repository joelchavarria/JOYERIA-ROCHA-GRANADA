/** Monetary values are integer minor units in the sale's currency. */
export type ReceiptBusiness = {
  name: string;
  logoUrl?: string;
  address?: string;
  contact?: string;
};

export type ReceiptLine = {
  id: string;
  description: string;
  variantLabel?: string;
  quantity: number;
  unitPriceMinor: number;
};

export type ReceiptSale = {
  reference: string;
  createdAt: string;
  currency: string;
  status: "completed" | "cancelled";
  paymentStatus: "unrecorded" | "pending" | "partially_paid" | "paid";
  paidMinor?: number;
  balanceMinor?: number;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  lines: ReceiptLine[];
};

export type ReceiptDocument = { business: ReceiptBusiness; sale: ReceiptSale };
