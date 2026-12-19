import { whatsappUrl } from "../domain/publicContact";
import type { StoreData } from "../types/content";
export function PaymentsSection({ data }: { data: StoreData }) {
  const banks = data.bank.filter(bank => bank.accountNumber && !/^0[0\-\s]*$/.test(bank.accountNumber));
  return <section className="section payments" id="pagos"><div className="section-heading"><p>ESTAMOS PARA AYUDARTE</p><h2>Hablemos de tu <em>próxima joya.</em></h2></div><p>Consulta con nosotros la disponibilidad, las opciones de pago y los detalles de tu compra.</p>{banks.length > 0 && <div className="bank-grid">{banks.map(bank => <article key={`${bank.bank}-${bank.accountNumber}`}><h3>{bank.bank}</h3><dl><div><dt>Nombre</dt><dd>{bank.accountName}</dd></div><div><dt>Cuenta</dt><dd>{bank.accountNumber}</dd></div><div><dt>Moneda</dt><dd>{bank.currency}</dd></div></dl><p>{bank.note}</p></article>)}</div>}{whatsappUrl(data.home.whatsapp) && <a className="primary-action compact" href={whatsappUrl(data.home.whatsapp)} target="_blank" rel="noreferrer">Escríbenos por WhatsApp ↗</a>}</section>;
}
