import type { PaymentAttempt } from './types';

type PaymentStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const paymentAttemptKey = (actorId: string) => `rocha-payment-attempt-v1:${actorId}`;

export function readPaymentAttempt(storage: PaymentStorage, actorId: string): PaymentAttempt | null {
  const raw = storage.getItem(paymentAttemptKey(actorId));
  if (!raw) return null;
  try {
    if (raw.length > 2000) throw new Error();
    const attempt = JSON.parse(raw) as PaymentAttempt;
    if (attempt.version !== 1 || attempt.actorId !== actorId || !uuid.test(attempt.actorId) || !uuid.test(attempt.requestId) || !uuid.test(attempt.saleId) ||
        typeof attempt.saleReference !== 'string' || !attempt.saleReference.trim() || attempt.saleReference.length > 200 || !/^[A-Z]{3}$/.test(attempt.currency) ||
        !Number.isSafeInteger(attempt.amountMinor) || attempt.amountMinor < 1 || attempt.amountMinor > 1_000_000_000_000 ||
        !['cash', 'bank_transfer'].includes(attempt.method) ||
        !(attempt.reference === null || (typeof attempt.reference === 'string' && attempt.reference.length <= 120 && attempt.reference.trim() === attempt.reference)) ||
        (attempt.method === 'cash' && attempt.reference !== null)) throw new Error();
    return attempt;
  } catch { throw new Error('No pudimos recuperar el pago pendiente. Revisa el historial antes de registrar otro pago.'); }
}

/** Persist before any RPC. A saved operation must be resolved, never silently replaced. */
export function savePaymentAttempt(storage: PaymentStorage, attempt: PaymentAttempt): void {
  const current = readPaymentAttempt(storage, attempt.actorId);
  if (current && JSON.stringify(current) !== JSON.stringify(attempt)) throw new Error('Hay un pago por confirmar. Resuélvelo antes de registrar otro.');
  storage.setItem(paymentAttemptKey(attempt.actorId), JSON.stringify(attempt));
  const saved = readPaymentAttempt(storage, attempt.actorId);
  if (!saved || JSON.stringify(saved) !== JSON.stringify(attempt)) throw new Error('No se pudo guardar la referencia del pago. No se ha enviado.');
}

export function clearPaymentAttempt(storage: PaymentStorage, attempt: PaymentAttempt): void {
  const current = readPaymentAttempt(storage, attempt.actorId);
  if (current?.requestId === attempt.requestId) {
    storage.removeItem(paymentAttemptKey(attempt.actorId));
    if (readPaymentAttempt(storage, attempt.actorId)?.requestId === attempt.requestId) throw new Error('No se pudo cerrar la referencia del pago. Reintenta la misma operación.');
  }
}
