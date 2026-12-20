import { FileDown, RefreshCw, ReceiptText, WalletCards } from 'lucide-react';
import { useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { Button } from '../../../components/ui/button';
import { Alert, AlertDescription } from '../../../components/ui/alert';
import { Badge } from '../../../components/ui/badge';
import { Receipt } from '../../../receipts/Receipt';
import { useReceiptDownload } from '../../../receipts/hooks/useReceiptDownload';
import type { ReceiptDocument } from '../../../receipts/types';
import { useSales } from '../hooks/useSales';
import { usePayments } from '../hooks/usePayments';
import { PaymentDialog } from './PaymentDialog';

function DownloadableReceipt({ document, onClose, returnFocusTo }: { document: ReceiptDocument; onClose: () => void; returnFocusTo: HTMLElement | null }) {
  const download = useReceiptDownload(document);
  return <Receipt {...document} onClose={onClose} returnFocusTo={returnFocusTo} onDownload={download.download} downloading={download.downloading} downloadError={download.downloadError} />;
}

export function SalesPanel({ actorId, online, version }: { actorId: string; online: boolean; version: number }) {
  const sales = useSales(online, version);
  const payments = usePayments(actorId, online);
  const receiptTrigger = useRef<HTMLButtonElement | null>(null);
  const paymentTrigger = useRef<HTMLButtonElement | null>(null);
  const reducedMotion = useReducedMotion();
  const openPayments = (id: string, trigger: HTMLButtonElement) => {
    paymentTrigger.current = trigger; sales.closeReceipt(); void payments.open(id);
  };
  return <section aria-label="Ventas registradas">
    <div className="admin-section-title"><div><h2>Ventas registradas</h2><p>Registra pagos recibidos, consulta el saldo y descarga el comprobante.</p></div><Button variant="outline" className="admin-button-secondary" disabled={!online || sales.loading} onClick={sales.refresh}><RefreshCw size={16} aria-hidden="true" />Actualizar ventas</Button></div>
    {payments.pending && <Alert className="mb-4"><AlertDescription><strong>Pago por confirmar</strong><p>Venta {payments.pending.saleReference}. Conservamos su referencia para comprobar el resultado sin duplicarlo.</p><Button variant="outline" disabled={!online || payments.submitting || !!payments.openingId} onClick={event => openPayments(payments.pending!.saleId, event.currentTarget)}>Revisar pago pendiente</Button></AlertDescription></Alert>}
    {payments.notice && <p role="status">{payments.notice}</p>}
    {payments.error && !payments.details && <Alert variant="destructive"><AlertDescription>{payments.error}</AlertDescription></Alert>}
    {payments.openingId && <p role="status">Consultando pagos…</p>}
    {sales.error && <Alert variant="destructive"><AlertDescription>{sales.error}</AlertDescription></Alert>}
    {(sales.loading || sales.openingId) && <p role="status">{sales.openingId ? 'Preparando comprobante…' : 'Cargando ventas…'}</p>}
    {!sales.loading && !sales.error && sales.sales.length === 0 && <div className="admin-empty"><ReceiptText size={30} aria-hidden="true" /><p>Tus ventas aparecerán aquí. Cada una tendrá su comprobante listo para descargar.</p></div>}
    {sales.sales.map((sale, index) => <m.article className="admin-order" key={sale.id} initial={reducedMotion ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : 0.18, delay: reducedMotion ? 0 : Math.min(index, 4) * 0.025 }}>
      <h3>Venta {sale.reference}</h3><p>{new Date(sale.created_at).toLocaleString('es-NI', { timeZone: 'America/Managua' })}</p>
      {sale.customer_name && <p>{sale.customer_name}</p>}<Badge variant="outline">{sale.status === 'completed' ? 'Registrada' : 'Anulada'}</Badge>
      <div className="flex flex-wrap gap-2"><Button disabled={!online || payments.submitting || !!payments.openingId || (!!payments.pending && payments.pending.saleId !== sale.id)} onClick={event => openPayments(sale.id, event.currentTarget)}><WalletCards size={16} aria-hidden="true" />Registrar pago</Button><Button variant="outline" disabled={!online || !!sales.openingId || payments.submitting} onClick={event => { receiptTrigger.current = event.currentTarget; void sales.openReceipt(sale.id); }}><FileDown size={16} aria-hidden="true" />Ver comprobante</Button></div>
    </m.article>)}
    <p>Se muestran hasta 100 ventas recientes. El comprobante no es una factura fiscal.</p>
    {sales.receipt && <DownloadableReceipt key={sales.receipt.sale.reference} document={sales.receipt} onClose={sales.closeReceipt} returnFocusTo={receiptTrigger.current} />}
    {payments.details && <PaymentDialog open {...payments.details} submitting={payments.submitting} error={payments.error} notice={payments.notice} online={online} onClose={payments.close} onSubmit={payments.submit} onRetry={payments.retry} returnFocusTo={paymentTrigger.current} pendingAttempt={payments.pending?.saleId === payments.details.saleId} pendingPayment={payments.pending?.saleId === payments.details.saleId ? { amountMinor: payments.pending.amountMinor, method: payments.pending.method, reference: payments.pending.reference || undefined } : undefined} />}
  </section>;
}
