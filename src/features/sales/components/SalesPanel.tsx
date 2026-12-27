import { FileDown, RefreshCw, ReceiptText, WalletCards } from 'lucide-react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import * as XLSX from 'xlsx';
import { Button } from '../../../components/ui/button';
import { Alert, AlertDescription } from '../../../components/ui/alert';
import { Badge } from '../../../components/ui/badge';
import { Receipt } from '../../../receipts/Receipt';
import { useReceiptDownload } from '../../../receipts/hooks/useReceiptDownload';
import type { ReceiptDocument } from '../../../receipts/types';
import { useSales } from '../hooks/useSales';
import { usePayments } from '../hooks/usePayments';
import { salesRepository } from '../api/supabaseSalesRepository';
import { PaymentDialog } from './PaymentDialog';
import type { SaleExportRecord } from '../domain/types';

function DownloadableReceipt({ document, onClose, returnFocusTo }: { document: ReceiptDocument; onClose: () => void; returnFocusTo: HTMLElement | null }) {
  const download = useReceiptDownload(document);
  return <Receipt {...document} onClose={onClose} returnFocusTo={returnFocusTo} onDownload={download.download} downloading={download.downloading} downloadError={download.downloadError} />;
}

export function SalesPanel({ actorId, online, version }: { actorId: string; online: boolean; version: number }) {
  const sales = useSales(online, version);
  const payments = usePayments(actorId, online);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const receiptTrigger = useRef<HTMLButtonElement | null>(null);
  const paymentTrigger = useRef<HTMLButtonElement | null>(null);
  const reducedMotion = useReducedMotion();
  const openPayments = (id: string, trigger: HTMLButtonElement) => {
    paymentTrigger.current = trigger; sales.closeReceipt(); void payments.open(id);
  };
  const exportSales = async () => {
    setExportError('');
    if (fromDate && toDate && fromDate > toDate) { setExportError('La fecha inicial no puede ser posterior a la fecha final.'); return; }
    const start = fromDate ? new Date(`${fromDate}T00:00:00`) : null;
    const end = toDate ? new Date(`${toDate}T00:00:00`) : null;
    if (end) end.setDate(end.getDate() + 1);
    setExporting(true);
    try {
      const rows = await salesRepository.exportRows(start?.toISOString() ?? null, end?.toISOString() ?? null, new AbortController().signal);
      const number = (value: number | string) => Number(value) / 100;
      const money = (value: number, currency: string) => new Intl.NumberFormat('es-NI', { style: 'currency', currency }).format(value);
      const workbookRows = rows.map((sale: SaleExportRecord) => {
        const total = sale.lines.reduce((sum, line) => sum + number(line.unit_price_minor) * line.quantity, 0);
        const paid = sale.payments.filter(payment => payment.status === 'recorded').reduce((sum, payment) => sum + number(payment.amount_minor), 0);
        return {
          Fecha: new Date(sale.created_at).toLocaleString('es-NI', { timeZone: 'America/Managua' }),
          Referencia: sale.reference,
          Cliente: sale.customer_name ?? 'Venta rápida',
          Dirección: sale.delivery_address ?? '',
          Productos: sale.lines.map(line => `${line.product_name}${line.variant_label ? ` (${line.variant_label})` : ''} × ${line.quantity}`).join(' | '),
          Total: money(total, sale.currency),
          Pagado: money(paid, sale.currency),
          Pendiente: money(Math.max(0, total - paid), sale.currency),
          Estado: sale.status === 'completed' ? (paid >= total ? 'Pagado' : 'Pendiente') : 'Anulada',
          Métodos_de_pago: sale.payments.filter(payment => payment.status === 'recorded').map(payment => payment.method === 'bank_transfer' ? 'Transferencia' : 'Efectivo').join(', '),
        };
      });
      const sheet = XLSX.utils.json_to_sheet(workbookRows.length ? workbookRows : [{ Fecha: '', Referencia: '', Estado: 'No hay ventas en el periodo seleccionado' }]);
      sheet['!cols'] = [{ wch: 20 }, { wch: 18 }, { wch: 24 }, { wch: 32 }, { wch: 60 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 24 }];
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, 'Ventas');
      const suffix = fromDate || toDate ? `${fromDate || 'inicio'}-${toDate || 'hoy'}` : 'completo';
      XLSX.writeFile(book, `ventas-joyeria-rocha-${suffix}.xlsx`);
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : 'No se pudo exportar el archivo.');
    } finally { setExporting(false); }
  };
  return <section aria-label="Ventas registradas">
    <div className="admin-section-title"><div><h2>Ventas registradas</h2><p>Registra pagos recibidos, consulta el saldo y descarga el comprobante.</p></div><Button variant="outline" className="admin-button-secondary" disabled={!online || sales.loading} onClick={sales.refresh}><RefreshCw size={16} aria-hidden="true" />Actualizar ventas</Button></div>
    <div className="mb-6 rounded-xl border border-border bg-background p-4" aria-label="Exportar ventas">
      <div className="mb-3 flex items-center gap-2"><FileSpreadsheet className="size-5 text-primary" aria-hidden="true" /><h3 className="font-semibold text-primary">Exportar ventas a Excel</h3></div>
      <p className="mb-4 text-sm text-muted-foreground">Selecciona un rango opcional. La fecha final incluye todo ese día.</p>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="grid gap-1 text-sm font-medium text-foreground">Desde<input className="min-h-11 rounded-md border border-input bg-background px-3 font-normal" type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} /></label>
        <label className="grid gap-1 text-sm font-medium text-foreground">Hasta<input className="min-h-11 rounded-md border border-input bg-background px-3 font-normal" type="date" value={toDate} onChange={event => setToDate(event.target.value)} /></label>
        <Button disabled={!online || exporting} onClick={() => void exportSales()}><Download className="size-4" aria-hidden="true" />{exporting ? 'Preparando…' : 'Descargar Excel'}</Button>
      </div>
      {exportError && <p className="mt-3 text-sm text-destructive" role="alert">{exportError}</p>}
    </div>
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
