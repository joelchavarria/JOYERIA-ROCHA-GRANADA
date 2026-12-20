import { useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import * as m from "motion/react-m";
import { ArrowLeft, Download, LoaderCircle, Printer, ReceiptText } from "lucide-react";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../components/ui/dialog";
import { Separator } from "../components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "../components/ui/alert";
import { formatReceiptDate, PAYMENT_STATUS_LABELS as paymentStatus, SALE_STATUS_LABELS as saleStatus, validateReceipt } from "./document";
import type { ReceiptBusiness, ReceiptSale } from "./types";
import "./receipt.css";

export type ReceiptProps = {
  business: ReceiptBusiness;
  sale: ReceiptSale;
  onClose?: () => void;
  onDownload?: () => void | Promise<void>;
  downloading?: boolean;
  downloadError?: string;
  returnFocusTo?: HTMLElement | null;
};

const officialLogo = "/brand/joyeria-rocha-logo.webp";
function receiptCalculation(business: ReceiptBusiness, sale: ReceiptSale) {
  try { return validateReceipt({ business, sale }); }
  catch { return null; }
}

/** Presentation of an authorized sale. Downloading is delegated to the caller. */
export function Receipt({ business, sale, onClose, onDownload, downloading = false, downloadError, returnFocusTo }: ReceiptProps) {
  const [open, setOpen] = useState(true);
  const openingElement = useRef(typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const reducedMotion = useReducedMotion();
  const calculation = receiptCalculation(business, sale);
  const valid = !!calculation;
  const paymentAmounts = calculation && sale.paidMinor !== undefined && sale.balanceMinor !== undefined
    ? { paidMinor: sale.paidMinor, balanceMinor: sale.balanceMinor } : null;
  const date = valid ? formatReceiptDate(sale.createdAt) : "";

  return <Dialog open={open} onOpenChange={value => { setOpen(value); if (!value) onClose?.(); }}>
    <DialogContent className="receipt-dialog grid max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-4xl" onCloseAutoFocus={event => {
      event.preventDefault();
      const target = returnFocusTo?.isConnected ? returnFocusTo : openingElement.current;
      if (target?.isConnected) target.focus({ preventScroll: true });
    }}>
      <div className="receipt-toolbar border-b border-border bg-background p-4 sm:p-5">
        <DialogHeader className="gap-1 pr-8 text-left">
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-primary"><ReceiptText className="size-5 shrink-0" aria-hidden="true" />Comprobante comercial</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">Revisa el detalle de la venta y descarga una copia para tu cliente.</DialogDescription>
        </DialogHeader>
        <div className="receipt-actions mt-4 flex flex-wrap items-center gap-2">
          <DialogClose asChild><Button type="button" variant="outline" className="min-h-11"><ArrowLeft className="size-4" aria-hidden="true" />Volver</Button></DialogClose>
          <div className="receipt-export-actions ml-auto flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="min-h-11" disabled={!valid || downloading} onClick={() => window.print()}><Printer className="size-4" aria-hidden="true" />Imprimir</Button>
            {onDownload && <Button type="button" className="min-h-11" disabled={!valid || downloading} aria-busy={downloading} onClick={() => void onDownload()}>{downloading ? <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}{downloading ? "Preparando PDF…" : "Descargar PDF"}</Button>}
          </div>
        </div>
        {downloading && <p className="receipt-download-status mt-3 text-sm text-muted-foreground" role="status">Estamos preparando tu archivo PDF.</p>}
        {downloadError && <Alert variant="destructive" className="mt-3"><AlertTitle>No se pudo descargar el PDF</AlertTitle><AlertDescription>{downloadError}</AlertDescription></Alert>}
      </div>

      <div className="receipt-preview overflow-y-auto overscroll-contain bg-background p-3 sm:p-6">
        {!valid || !calculation ? <Alert variant="destructive"><AlertTitle>Comprobante no disponible</AlertTitle><AlertDescription>Faltan datos válidos de la venta. Vuelve al historial y revisa la información.</AlertDescription></Alert> : <m.article className="receipt-print-root" initial={reducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : 0.18 }}>
          <header className="receipt-header">
            <div className="receipt-business">
              <img src={business.logoUrl || officialLogo} alt={`Logo de ${business.name}`} width={80} height={80} onError={event => {
                const fallback = new URL(officialLogo, window.location.href).href;
                if (event.currentTarget.src !== fallback) event.currentTarget.src = fallback;
                else event.currentTarget.hidden = true;
              }} />
              <div><p className="receipt-eyebrow">JOYAS PARA RECORDAR</p><h1>{business.name}</h1>{business.address && <p className="receipt-address">{business.address}</p>}{business.contact && <p className="receipt-contact">{business.contact}</p>}</div>
            </div>
            <div className="receipt-reference"><span>COMPROBANTE COMERCIAL</span><strong>N.º {sale.reference}</strong><time dateTime={sale.createdAt}>{date}</time><small>Hora de Nicaragua</small></div>
          </header>

          <div className="receipt-customer"><span>CLIENTE</span><strong>{sale.customerName?.trim() || "Cliente no registrado"}</strong>{sale.customerPhone && <p>Teléfono: {sale.customerPhone}</p>}{sale.customerAddress && <p>Dirección de entrega: {sale.customerAddress}</p>}</div>
          <dl className="receipt-meta grid grid-cols-2 gap-3 rounded-lg border border-border bg-background p-4">
            <div><dt className="mb-2 text-xs font-medium text-muted-foreground">Estado de la venta</dt><dd><Badge variant="outline" className="receipt-sale-status border-border bg-white text-primary">{saleStatus[sale.status]}</Badge></dd></div>
            <div><dt className="mb-2 text-xs font-medium text-muted-foreground">Estado del pago</dt><dd><Badge variant="outline" className="receipt-payment-status border-border bg-white text-primary">{paymentStatus[sale.paymentStatus]}</Badge></dd></div>
          </dl>
          {sale.status === "cancelled" && <p className="receipt-status-note">Esta venta está anulada. El estado del pago se muestra por separado según sus registros.</p>}

          <div className="receipt-table-wrap"><table className="receipt-table" role="table">
            <caption>Detalle de la compra</caption>
            <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Producto</th><th scope="col" role="columnheader">Cantidad</th><th scope="col" role="columnheader">Precio unitario</th><th scope="col" role="columnheader">Importe</th></tr></thead>
            <tbody role="rowgroup">{sale.lines.map((line, index) => <tr key={line.id} role="row"><td role="cell"><strong>{line.description}</strong>{line.variantLabel && <small>{line.variantLabel}</small>}</td><td role="cell"><span className="receipt-cell-label" aria-hidden="true">Cantidad</span>{line.quantity}</td><td role="cell"><span className="receipt-cell-label" aria-hidden="true">Precio unit.</span>{calculation.format(line.unitPriceMinor)}</td><td role="cell"><span className="receipt-cell-label" aria-hidden="true">Importe</span>{calculation.format(calculation.lineTotals[index])}</td></tr>)}</tbody>
          </table></div>
          <div className="receipt-total"><div><span>Total de la venta</span><small>{sale.currency}</small></div><strong>{calculation.format(calculation.totalMinor)}</strong></div>
          {paymentAmounts && <dl className="receipt-payments-summary"><div><dt>Recibido</dt><dd>{calculation.format(paymentAmounts.paidMinor)}</dd></div><div><dt>Saldo pendiente</dt><dd>{calculation.format(paymentAmounts.balanceMinor)}</dd></div></dl>}
          <div className="receipt-closing"><p>Gracias por elegir {business.name}.</p><Separator className="my-4 bg-border" /><p className="receipt-footnote">Comprobante comercial · No es una factura fiscal.</p></div>
        </m.article>}
      </div>
    </DialogContent>
  </Dialog>;
}
