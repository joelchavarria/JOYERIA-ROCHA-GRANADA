type Line = { variantId: string; quantity: number };
export type RequestPayload = { requestId: string; customerName: string; customerPhone: string; deliveryAddress?: string; notes?: string; lines: Line[] };
type ResponseLine = { product_name: string; variant_label: string; quantity: number; unit_price_minor: string; currency: string };
export type OrderResponse = { reference: string; status: string; lines: ResponseLine[] };
export type Attempt = { payload: RequestPayload; summary: string[]; result?: OrderResponse };
const key = 'joyeria-rocha-order-attempt-v1';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isOrderResponse(value: unknown): value is OrderResponse {
  if (!value || typeof value !== 'object') return false;
  const data = value as OrderResponse;
  return typeof data.reference === 'string' && data.reference.length > 0 && data.reference.length <= 128 && ['requested', 'in_conversation', 'confirmed', 'completed', 'cancelled'].includes(data.status) && Array.isArray(data.lines) && data.lines.length > 0 && data.lines.length <= 50 && data.lines.every(line => !!line && typeof line.product_name === 'string' && line.product_name.length > 0 && typeof line.variant_label === 'string' && Number.isInteger(line.quantity) && line.quantity > 0 && line.quantity <= 999 && typeof line.unit_price_minor === 'string' && /^\d{1,30}$/.test(line.unit_price_minor) && /^[A-Z]{3}$/.test(line.currency));
}

function validAttempt(value: unknown): value is Attempt {
  if (!value || typeof value !== 'object') return false;
  const data = value as Attempt; const payload = data.payload;
  return !!payload && typeof payload === 'object' && typeof payload.requestId === 'string' && uuid.test(payload.requestId)
    && typeof payload.customerName === 'string' && payload.customerName.length > 0 && payload.customerName.length <= 120
    && typeof payload.customerPhone === 'string' && payload.customerPhone.length >= 7 && payload.customerPhone.length <= 30
    && (payload.deliveryAddress === undefined || (typeof payload.deliveryAddress === 'string' && payload.deliveryAddress.length <= 500))
    && (payload.notes === undefined || (typeof payload.notes === 'string' && payload.notes.length <= 1000))
    && Array.isArray(payload.lines) && payload.lines.length > 0 && payload.lines.length <= 50 && payload.lines.every(line => !!line && typeof line.variantId === 'string' && uuid.test(line.variantId) && Number.isInteger(line.quantity) && line.quantity > 0 && line.quantity <= 999)
    && new Set(payload.lines.map(line => line.variantId.toLowerCase())).size === payload.lines.length
    && Array.isArray(data.summary) && data.summary.length <= 50 && data.summary.every(item => typeof item === 'string' && item.length <= 1000)
    && (data.result === undefined || isOrderResponse(data.result));
}

/** Session storage is tab-scoped; never store challenge tokens or credentials. */
export function loadAttempt(storage: Pick<Storage, 'getItem' | 'removeItem'>): Attempt | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (validAttempt(parsed)) return parsed;
    storage.removeItem(key);
  } catch { /* Storage may be disabled or contain invalid JSON. */ }
  return null;
}

export function persistAttempt(storage: Pick<Storage, 'setItem' | 'removeItem'>, attempt: Attempt | null): boolean {
  try {
    if (attempt) storage.setItem(key, JSON.stringify(attempt));
    else storage.removeItem(key);
    return true;
  } catch { return false; }
}
