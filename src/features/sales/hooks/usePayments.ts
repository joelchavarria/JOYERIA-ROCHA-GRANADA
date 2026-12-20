import { useCallback, useEffect, useRef, useState } from 'react';
import { salesRepository } from '../api/supabaseSalesRepository';
import { clearPaymentAttempt, paymentAttemptKey, readPaymentAttempt, savePaymentAttempt } from '../domain/paymentAttempt';
import { paymentInput, PaymentRegistrationError } from '../domain/payments';
import type { PaymentAttempt, PaymentDetails, PaymentFormInput, SalesRepository } from '../domain/types';

const message = (cause: unknown) => cause instanceof Error ? cause.message : 'No se pudo completar la operación.';

/** A durable, actor-scoped outbox keeps uncertain payments safe across reloads. */
export function usePayments(actorId: string, online: boolean, repository: SalesRepository = salesRepository) {
  const [details, setDetails] = useState<PaymentDetails | null>(null);
  const [pending, setPending] = useState<PaymentAttempt | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  const request = useRef<AbortController | null>(null);
  const selectedId = useRef<string | null>(null);

  const syncPending = useCallback(() => {
    try { const saved = readPaymentAttempt(localStorage, actorId); setPending(saved); return saved; }
    catch (cause) { setError(message(cause)); throw cause; }
  }, [actorId]);

  useEffect(() => {
    mounted.current = true;
    try { syncPending(); } catch { /* Display recovery error, never send a new request. */ }
    const sync = (event: StorageEvent) => {
      if (event.key === paymentAttemptKey(actorId) || event.key === null) { try { syncPending(); } catch { /* Keep blocked. */ } }
    };
    window.addEventListener('storage', sync);
    return () => { mounted.current = false; request.current?.abort(); window.removeEventListener('storage', sync); };
  }, [actorId, syncPending]);

  const load = useCallback(async (id: string) => {
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    const result = await repository.payments(id, controller.signal);
    if (!controller.signal.aborted && mounted.current && selectedId.current === id) setDetails(result);
  }, [repository]);

  const open = useCallback(async (id: string) => {
    if (!online || busy.current) return;
    selectedId.current = id; setOpeningId(id); setDetails(null); setError(''); setNotice('');
    try { syncPending(); await load(id); }
    catch (cause) { if (mounted.current && selectedId.current === id) setError(message(cause)); }
    finally { if (mounted.current && selectedId.current === id) setOpeningId(null); }
  }, [online, syncPending, load]);

  const close = useCallback(() => {
    request.current?.abort(); selectedId.current = null; setDetails(null); setOpeningId(null);
  }, []);

  const send = async (attempt: PaymentAttempt) => {
    try {
      await repository.registerPayment(attempt);
      clearPaymentAttempt(localStorage, attempt);
      if (mounted.current) { syncPending(); setNotice('Pago registrado. El comprobante ya refleja el saldo actualizado.'); }
    } catch (cause) {
      if (cause instanceof PaymentRegistrationError && cause.definitive) {
        clearPaymentAttempt(localStorage, attempt);
        if (mounted.current) syncPending();
      }
      if (mounted.current) setError(message(cause));
    }
    // A lost response may already have committed: always re-read the balance.
    if (mounted.current && selectedId.current === attempt.saleId) {
      try { await load(attempt.saleId); }
      catch { if (mounted.current) { setDetails(null); setError('Vuelve a abrir la venta para consultar su saldo. La referencia pendiente se conserva hasta confirmar el resultado.'); } }
    }
  };

  const run = async (input?: PaymentFormInput) => {
    if (!online || busy.current) return;
    busy.current = true; setSubmitting(true); setError(''); setNotice('');
    try {
      const claim = () => {
        const existing = readPaymentAttempt(localStorage, actorId);
        if (!input) {
          if (!existing) throw new Error('Este pago ya se confirmó. Actualiza el historial.');
          return existing;
        }
        if (existing) throw new Error('Hay un pago por confirmar. Revisa y reintenta ese pago antes de registrar otro.');
        if (!details) throw new Error('Abre primero la venta.');
        const attempt: PaymentAttempt = {
          version: 1, requestId: crypto.randomUUID(), actorId, saleId: details.saleId,
          saleReference: details.saleReference, currency: details.currency, ...paymentInput(input, details),
        };
        savePaymentAttempt(localStorage, attempt);
        return attempt;
      };
      // Secure-context Web Locks serialize the claim across tabs of this browser.
      const attempt = navigator.locks ? await navigator.locks.request(paymentAttemptKey(actorId), claim) : claim();
      if (mounted.current) setPending(attempt);
      await send(attempt);
    } catch (cause) { if (mounted.current) { setError(message(cause)); try { syncPending(); } catch { /* Already reported. */ } } }
    finally { busy.current = false; if (mounted.current) setSubmitting(false); }
  };

  return { details, pending, error, notice, openingId, submitting, open, close, submit: (input: PaymentFormInput) => run(input), retry: () => run() };
}
