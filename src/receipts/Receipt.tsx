import { calculateReceipt } from "./calculations";
import type { ReceiptBusiness, ReceiptSale } from "./types";
import "./receipt.css";

export type ReceiptProps = {
  business: ReceiptBusiness;
  sale: ReceiptSale;
  onClose?: () => void;
};

const saleStatus: Record<ReceiptSale["status"], string> = { completed: "Finalizada", cancelled: "Anulada" };
const paymentStatus: Record<ReceiptSale["paymentStatus"], string> = {
  unrecorded: "No registrado", pending: "Pendiente", partially_paid: "Pago parcial", paid: "Pagado",
};

/** Commercial receipt only; it is not a fiscal invoice. No data is stored or sent. */
export function Receipt({ business, sale, onClose }: ReceiptProps) {
  const calculation = calculateReceipt(sale.lines, sale.currency);
  const parsedDate = new Date(sale.createdAt);
  const valid = calculation && business.name.trim() && sale.reference.trim() &&
    !Number.isNaN(parsedDate.getTime()) && saleStatus[sale.status] && paymentStatus[sale.paymentStatus];

  if (!valid || !calculation) return <section className="receipt-error" role="alert">No se puede generar el comprobante: faltan datos válidos de la venta.</section>;
  const date = new Intl.DateTimeFormat("es-NI", { dateStyle: "long", timeStyle: "short" }).format(parsedDate);

  return <section className="receipt-shell" aria-label="Vista previa del comprobante comercial">
    <div className="receipt-actions">
      {onClose && <button type="button" onClick={onClose}>Volver</button>}
      <button type="button" onClick={() => window.print()}>Imprimir o guardar como PDF</button>
    </div>
    <article className="receipt-print-root">
      <header className="receipt-header">
        <div className="receipt-business">
          {business.logoUrl && <img src={business.logoUrl} alt={`Logo de ${business.name}`} />}
          <div><h1>{business.name}</h1>{business.address && <p>{business.address}</p>}{business.contact && <p>{business.contact}</p>}</div>
        </div>
        <div className="receipt-reference"><strong>Comprobante de venta</strong><span>N.º {sale.reference}</span><span>{date}</span></div>
      </header>
      <div className="receipt-meta">
        {sale.customerName && <div><span>Cliente</span><strong>{sale.customerName}</strong></div>}
        <div><span>Venta</span><strong>{saleStatus[sale.status]}</strong></div>
        <div><span>Pago</span><strong>{paymentStatus[sale.paymentStatus]}</strong></div>
      </div>
      <div className="receipt-table-wrap"><table className="receipt-table">
        <thead><tr><th scope="col">Detalle</th><th scope="col">Cantidad</th><th scope="col">Precio unitario</th><th scope="col">Importe</th></tr></thead>
        <tbody>{sale.lines.map((line, index) => <tr key={line.id}><td>{line.description}{line.variantLabel && <small>{line.variantLabel}</small>}</td><td>{line.quantity}</td><td>{calculation.format(line.unitPriceMinor)}</td><td>{calculation.format(calculation.lineTotals[index])}</td></tr>)}</tbody>
      </table></div>
      <div className="receipt-total"><span>Total</span><strong>{calculation.format(calculation.totalMinor)}</strong></div>
      <p className="receipt-footnote">Comprobante comercial · No es una factura fiscal.</p>
    </article>
  </section>;
}
