import { useId, useState, type FormEvent } from 'react';
import { Banknote, CheckCircle2, History, LoaderCircle, WalletCards } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '../../../components/ui/alert';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../../../components/ui/dialog';
import { displayMinor, parseMinor } from '../../../domain/money';
import { minorUnitDivisor } from '../../../domain/storefront';
import { formatReceiptDate } from '../../../receipts/document';
import type { PaymentFormInput as PaymentInput, PaymentHistoryItem } from '../domain/types';
import './payment-dialog.css';

export type { PaymentInput, PaymentHistoryItem };
export type PaymentDialogProps = {
  open: boolean;
  onClose: () => void;
  saleReference: string;
  saleStatus: 'completed' | 'cancelled';
  currency: string;
  totalMinor: number;
  paidMinor: number;
  balanceMinor: number;
  payments: PaymentHistoryItem[];
  submitting: boolean;
  error?: string;
  notice?: string;
  pendingAttempt: boolean;
  pendingPayment?: { amountMinor: number; method: PaymentInput['method']; reference?: string };
  online: boolean;
  returnFocusTo?: HTMLElement | null;
  onSubmit: (value: PaymentInput) => void | Promise<void>;
  onRetry: () => void | Promise<void>;
};

const methodNames = { cash: 'Efectivo', bank_transfer: 'Transferencia bancaria' };
function formatAmount(amount: number, currency: string) {
  return new Intl.NumberFormat('es-NI', { style: 'currency', currency }).format(amount / minorUnitDivisor(currency));
}

function PaymentForm({ balanceMinor, currency, submitting, disabled, onSubmit }: Pick<PaymentDialogProps, 'balanceMinor' | 'currency' | 'submitting' | 'onSubmit'> & { disabled: boolean }) {
  const id = useId();
  const [amount, setAmount] = useState(() => displayMinor(BigInt(balanceMinor), currency));
  const [method, setMethod] = useState<PaymentInput['method']>('cash');
  const [reference, setReference] = useState('');
  const [validationError, setValidationError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || submitting) return;
    const parsed = parseMinor(amount, currency);
    if (parsed === null || parsed <= 0) { setValidationError('Escribe un importe mayor que cero con los decimales de esta moneda.'); return; }
    if (parsed > balanceMinor) { setValidationError('El importe no puede superar el saldo pendiente de la venta.'); return; }
    setValidationError('');
    void onSubmit({ amount, method, reference: method === 'bank_transfer' ? reference.trim() : '' });
  }
  return <form className="payment-form grid gap-4" onSubmit={submit} aria-busy={submitting}>
    <h3 className="text-base font-semibold text-primary">Registrar un pago</h3>
    <label className="grid gap-2 text-sm font-medium" htmlFor={`${id}-method`}>Método de pago
      <select id={`${id}-method`} className="payment-field" disabled={disabled || submitting} value={method} onChange={event => setMethod(event.target.value as PaymentInput['method'])}>
        <option value="cash">Efectivo</option><option value="bank_transfer">Transferencia bancaria</option>
      </select>
    </label>
    <label className="grid gap-2 text-sm font-medium" htmlFor={`${id}-amount`}>Monto recibido
      <input id={`${id}-amount`} className="payment-field" inputMode="decimal" autoComplete="off" required disabled={disabled || submitting} value={amount} onChange={event => { setAmount(event.target.value); setValidationError(''); }} aria-invalid={!!validationError} aria-describedby={`${id}-amount-help${validationError ? ` ${id}-error` : ''}`} />
    </label>
    <p id={`${id}-amount-help`} className="-mt-2 text-xs text-muted-foreground">Registra dinero que ya recibiste, como abono o pago completo. Máximo: {formatAmount(balanceMinor, currency)}.</p>
    {method === 'bank_transfer' && <label className="grid gap-2 text-sm font-medium" htmlFor={`${id}-reference`}>Referencia de transferencia (opcional)
      <input id={`${id}-reference`} className="payment-field" maxLength={120} autoComplete="off" disabled={disabled || submitting} value={reference} onChange={event => setReference(event.target.value)} placeholder="Número o referencia del comprobante" />
    </label>}
    {validationError && <p id={`${id}-error`} className="text-sm text-destructive" role="alert">{validationError}</p>}
    <Button type="submit" className="min-h-11 w-full" disabled={disabled || submitting}>{submitting ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Banknote className="size-4" aria-hidden="true" />}{submitting ? 'Registrando pago…' : 'Registrar pago'}</Button>
  </form>;
}

/** Read-only totals and history; the caller owns persistence and idempotent retries. */
export function PaymentDialog({ open, onClose, saleReference, saleStatus, currency, totalMinor, paidMinor, balanceMinor, payments, submitting, error, notice, pendingAttempt, pendingPayment, online, returnFocusTo, onSubmit, onRetry }: PaymentDialogProps) {
  const validTotals = [totalMinor, paidMinor, balanceMinor].every(value => Number.isSafeInteger(value) && value >= 0)
    && balanceMinor === Math.max(0, totalMinor - paidMinor);
  const canRegister = online && validTotals && saleStatus === 'completed' && balanceMinor > 0;
  return <Dialog open={open} onOpenChange={value => { if (!value) onClose(); }}>
    <DialogContent className="payment-dialog grid max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-xl" onCloseAutoFocus={event => {
      if (returnFocusTo?.isConnected) { event.preventDefault(); returnFocusTo.focus({ preventScroll: true }); }
    }}>
      <DialogHeader className="border-b border-border bg-background p-5 pr-14 text-left">
        <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-primary"><WalletCards className="size-5 shrink-0" aria-hidden="true" />Pagos de la venta</DialogTitle>
        <DialogDescription className="break-words text-sm">Venta {saleReference}</DialogDescription>
      </DialogHeader>
      <div className="payment-dialog-body min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
        {!validTotals ? <Alert variant="destructive"><AlertTitle>No se puede registrar el pago</AlertTitle><AlertDescription>Los importes de esta venta necesitan revisión. Vuelve a cargar sus datos.</AlertDescription></Alert> : <>
          <dl className="payment-summary mb-5 grid grid-cols-3 gap-2 rounded-xl border border-border bg-background p-3 sm:p-4">
            <div><dt>Total de la venta</dt><dd>{formatAmount(totalMinor, currency)}</dd></div>
            <div><dt>Recibido</dt><dd>{formatAmount(paidMinor, currency)}</dd></div>
            <div className="payment-balance"><dt>Saldo pendiente</dt><dd>{formatAmount(balanceMinor, currency)}</dd></div>
          </dl>
          {!online && <Alert className="mb-4"><AlertTitle>Sin conexión</AlertTitle><AlertDescription>Conéctate para registrar o confirmar un pago.</AlertDescription></Alert>}
          {saleStatus === 'cancelled' && <Alert className="mb-4"><AlertTitle>Venta anulada</AlertTitle><AlertDescription>Esta venta no admite nuevos pagos.</AlertDescription></Alert>}
          {error && <Alert variant="destructive" className="mb-4"><AlertTitle>No se pudo confirmar el pago</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
          {notice && <div className="mb-4 flex items-start gap-2 rounded-lg border border-border bg-background p-3 text-sm text-primary" role="status"><CheckCircle2 className="size-4 shrink-0" aria-hidden="true" /><p>{notice}</p></div>}
          {pendingAttempt ? <div className="payment-pending rounded-xl border border-border bg-background p-4">
            <h3 className="mb-2 text-base font-semibold text-primary">Pago por confirmar</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">Hay un pago pendiente de confirmación. Reintenta la misma operación para comprobar el resultado sin registrarlo otra vez.</p>
            {pendingPayment && <dl className="payment-pending-details mt-3 grid gap-2 text-sm"><div><dt>Método</dt><dd>{methodNames[pendingPayment.method]}</dd></div><div><dt>Monto recibido</dt><dd>{formatAmount(pendingPayment.amountMinor, currency)}</dd></div>{pendingPayment.reference && <div><dt>Referencia</dt><dd>{pendingPayment.reference}</dd></div>}</dl>}
            <Button type="button" className="mt-4 min-h-11 w-full" disabled={!online || submitting} onClick={() => void onRetry()}>{submitting && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}{submitting ? 'Confirmando pago…' : 'Reintentar el mismo pago'}</Button>
          </div> : balanceMinor === 0 ? <div className="payment-complete rounded-xl border border-border bg-background p-4" role="status"><CheckCircle2 className="size-6 text-primary" aria-hidden="true" /><div><h3 className="font-semibold text-primary">Pago completo</h3><p className="mt-1 text-sm text-muted-foreground">Esta venta no tiene saldo pendiente.</p></div></div> : <PaymentForm key={`${saleReference}:${balanceMinor}`} balanceMinor={balanceMinor} currency={currency} submitting={submitting} disabled={!canRegister} onSubmit={onSubmit} />}
        </>}
        <section className="payment-history mt-6 border-t border-border pt-5" aria-labelledby="payment-history-title">
          <h3 id="payment-history-title" className="mb-3 flex items-center gap-2 text-base font-semibold text-primary"><History className="size-4" aria-hidden="true" />Pagos registrados</h3>
          {payments.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay pagos registrados para esta venta.</p> : <ol className="grid gap-3">{payments.map(payment => <li key={payment.id} className="rounded-lg border border-border p-3">
            <div className="payment-history-title"><strong>{payment.method === 'cash' || payment.method === 'bank_transfer' ? methodNames[payment.method] : 'Otro método'}</strong><span>{formatAmount(payment.amountMinor, currency)}</span></div>
            <p>{formatReceiptDate(payment.createdAt)}</p>{payment.reference && <p className="payment-reference">Referencia: {payment.reference}</p>}
          </li>)}</ol>}
        </section>
      </div>
      <div className="flex justify-end border-t border-border bg-background px-4 py-3"><DialogClose asChild><Button type="button" variant="outline" className="min-h-11">Volver</Button></DialogClose></div>
    </DialogContent>
  </Dialog>;
}
