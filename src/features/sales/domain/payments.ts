import { minorInteger, parseMinor } from '../../../domain/money.ts';
import type { PaymentDetails, PaymentFormInput, SalePaymentRecord } from './types';

export function paymentBalance(totalMinor: number, payments: SalePaymentRecord[]) {
  if (!Number.isSafeInteger(totalMinor) || totalMinor < 0 || totalMinor > 1_000_000_000_000) throw new Error('Total de venta inválido.');
  let paid = 0n;
  for (const payment of payments) {
    if (payment.status !== 'recorded' && payment.status !== 'cancelled') throw new Error('Estado de pago inválido.');
    if (payment.status === 'cancelled') continue;
    const value = minorInteger(payment.amount_minor);
    if (value === null || value <= 0n) throw new Error('Importe de pago inválido.');
    paid += value;
    if (paid > 1_000_000_000_000n) throw new Error('Importe de pago fuera de límite.');
  }
  const paidMinor = Number(paid);
  const balanceMinor = Math.max(0, totalMinor - paidMinor);
  return { paidMinor, balanceMinor, paymentStatus: balanceMinor === 0 ? 'paid' as const : 'pending' as const };
}

export function paymentInput(input: PaymentFormInput, details: PaymentDetails) {
  if (details.saleStatus !== 'completed') throw new Error('No se pueden registrar pagos en una venta anulada.');
  const amountMinor = parseMinor(input.amount, details.currency);
  if (amountMinor === null || amountMinor <= 0 || amountMinor > details.balanceMinor) throw new Error('Introduce un monto mayor que cero y no superior al saldo pendiente.');
  if (input.method !== 'cash' && input.method !== 'bank_transfer') throw new Error('Selecciona efectivo o transferencia.');
  const reference = input.method === 'bank_transfer' ? input.reference.trim() || null : null;
  if (reference && reference.length > 120) throw new Error('La referencia admite hasta 120 caracteres.');
  return { amountMinor, method: input.method, reference };
}

export class PaymentRegistrationError extends Error {
  readonly definitive: boolean;
  constructor(message: string, definitive: boolean) { super(message); this.name = 'PaymentRegistrationError'; this.definitive = definitive; }
}
