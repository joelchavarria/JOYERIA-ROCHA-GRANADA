import { ArrowRight, Gem, HeartHandshake, MapPin, MessageCircle } from "lucide-react";
import { useStoreBranding } from "../features/branding/hooks/useStoreBranding";
import { DEFAULT_BRANDING } from "../features/branding/domain/branding";
import type { StoreData } from "../types/content";
import type { Route } from "../domain/storefront";
import { RevealSection } from "../components/motion/RevealSection";

type Props = { data: StoreData; whatsappUrl: string; navigate: (route: Route) => void };

export function HomePage({ data, whatsappUrl, navigate }: Props) {
  const brand = useStoreBranding();
  return <>
    <section className="brand-cover" id="inicio" aria-label={`Bienvenidos a ${brand.name}`}>
      <img
        src={brand.coverUrl}
        onError={event => { if (!event.currentTarget.src.endsWith(DEFAULT_BRANDING.coverUrl)) event.currentTarget.src = DEFAULT_BRANDING.coverUrl; }}
        alt={`Portada de ${brand.name}`}
        width={1600}
        height={604}
        fetchPriority="high"
      />
    </section>

    <RevealSection className="section brand-about" id="nosotros" aria-labelledby="about-title">
      <div className="brand-about-heading">
        <p className="eyebrow">QUIÉNES SOMOS</p>
        <h1 id="about-title">{brand.name}.<br /><em>Un detalle para recordar.</em></h1>
        <span className="brand-location"><MapPin size={16} aria-hidden="true" />{data.home.location || "Granada, Nicaragua"}</span>
      </div>
      <div className="brand-about-copy">
        <p>Somos {brand.name}, en Granada, Nicaragua. Te acompañamos a encontrar una joya para regalar, celebrar una ocasión especial o hacer parte de tu día a día.</p>
        <p>Tenemos pulseras, cadenas y aretes en oro y en el material de tu preferencia. Contáctanos para conocer las opciones y los detalles de cada pieza.</p>
        <button className="primary-action" type="button" onClick={() => navigate("/catalogo")}>Conocer la colección <ArrowRight size={17} aria-hidden="true" /></button>
      </div>
    </RevealSection>

    <RevealSection className="section brand-services" id="servicios" aria-labelledby="services-title">
      <div className="section-heading">
        <p>NUESTROS SERVICIOS</p>
        <h2 id="services-title">Te acompañamos<br /><em>en cada elección.</em></h2>
      </div>
      <div className="brand-services-grid">
        <article>
          <Gem size={26} strokeWidth={1.4} aria-hidden="true" />
          <h3>Venta de joyas</h3>
          <p>Explora nuestras pulseras, cadenas y aretes. Consulta las opciones de material y los detalles de cada pieza.</p>
        </article>
        <article>
          <HeartHandshake size={26} strokeWidth={1.4} aria-hidden="true" />
          <h3>Asesoría personalizada</h3>
          <p>Cuéntanos qué buscas. Te orientamos para elegir un detalle acorde con tu estilo y la ocasión.</p>
        </article>
        <article>
          <MessageCircle size={26} strokeWidth={1.4} aria-hidden="true" />
          <h3>Atención de pedidos</h3>
          <p>Consulta precios y disponibilidad con la tienda, y coordina los detalles de tu compra directamente con nosotros.</p>
        </article>
      </div>
      {whatsappUrl && <div className="brand-contact">
        <p>¿Tienes una pieza en mente? Conversemos.</p>
        <a className="primary-action" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={17} aria-hidden="true" /> Hablar con la tienda</a>
      </div>}
    </RevealSection>
  </>;
}
