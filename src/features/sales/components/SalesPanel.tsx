import { FileDown, RefreshCw, ReceiptText } from 'lucide-react';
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

function DownloadableReceipt({ document, onClose, returnFocusTo }: { document: ReceiptDocument; onClose: () => void; returnFocusTo: HTMLElement | null }) {
  const download = useReceiptDownload(document);
  return <Receipt {...document} onClose={onClose} returnFocusTo={returnFocusTo} onDownload={download.download} downloading={download.downloading} downloadError={download.downloadError} />;
}

export function SalesPanel({ online, version }: { online: boolean; version: number }) {
  const sales = useSales(online, version);
  const receiptTrigger = useRef<HTMLButtonElement | null>(null);
  const reducedMotion = useReducedMotion();
  return <section aria-label="Ventas registradas">
    <div className="admin-section-title"><div><h2>Ventas registradas</h2><p>Revisa el detalle y descarga el comprobante de cada venta.</p></div><Button variant="outline" className="admin-button-secondary" disabled={!online || sales.loading} onClick={sales.refresh}><RefreshCw size={16} aria-hidden="true" />Actualizar ventas</Button></div>
    {sales.error && <Alert variant="destructive"><AlertDescription>{sales.error}</AlertDescription></Alert>}
    {(sales.loading || sales.openingId) && <p role="status">{sales.openingId ? 'Preparando comprobante…' : 'Cargando ventas…'}</p>}
    {!sales.loading && !sales.error && sales.sales.length === 0 && <div className="admin-empty"><ReceiptText size={30} aria-hidden="true" /><p>Tus ventas aparecerán aquí. Cada una tendrá su comprobante listo para descargar.</p></div>}
    {sales.sales.map((sale, index) => <m.article className="admin-order" key={sale.id} initial={reducedMotion ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : 0.18, delay: reducedMotion ? 0 : Math.min(index, 4) * 0.025 }}>
      <h3>Venta {sale.reference}</h3><p>{new Date(sale.created_at).toLocaleString('es-NI', { timeZone: 'America/Managua' })}</p>
      {sale.customer_name && <p>{sale.customer_name}</p>}<Badge variant="outline">{sale.status === 'completed' ? 'Registrada' : 'Anulada'}</Badge>
      <div><Button disabled={!online || !!sales.openingId} onClick={event => { receiptTrigger.current = event.currentTarget; void sales.openReceipt(sale.id); }}><FileDown size={16} aria-hidden="true" />Ver comprobante</Button></div>
    </m.article>)}
    <p>Se muestran hasta 100 ventas recientes. El comprobante no es una factura fiscal.</p>
    {sales.receipt && <DownloadableReceipt key={sales.receipt.sale.reference} document={sales.receipt} onClose={sales.closeReceipt} returnFocusTo={receiptTrigger.current} />}
  </section>;
}
