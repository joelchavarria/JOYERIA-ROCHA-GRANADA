import { useState } from "react";
import { ArrowRight, MapPin, MessageCircle } from "lucide-react";
import type { Product, StoreData } from "../types/content";
import type { Route } from "../domain/storefront";
import { ProductCard } from "../components/ProductCard";
import { PaymentsSection } from "../components/PaymentsSection";

const FALLBACK_HERO_IMAGE = "/products/joyeria-rocha-01.webp";

function HeroImage({ src }: { src: string | undefined }) {
  const [useFallback, setUseFallback] = useState(!src);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  const imageSrc = useFallback ? FALLBACK_HERO_IMAGE : src;

  if (fallbackFailed) {
    return <div className="hero-image-placeholder" role="img" aria-label="Joyería Rocha">✧</div>;
  }

  return <img src={imageSrc} alt="Una pieza de Joyería Rocha" onError={() => {
    if (useFallback || imageSrc === FALLBACK_HERO_IMAGE) setFallbackFailed(true);
    else setUseFallback(true);
  }} />;
}

type Props = { data: StoreData; whatsappUrl: string; navigate: (route: Route) => void; addToCart: (product: Product) => void };
export function HomePage({ data, whatsappUrl, navigate, addToCart }: Props) {
  const featured = data.products.filter((product) => product.featured).slice(0, 4);
  return <>
    <section className="hero" id="inicio">
      <div className="hero-content">
        <p>JOYERÍA ROCHA <span> / </span> GRANADA, NICARAGUA</p>
        <h1>Historias que<br /><em>brillan contigo.</em></h1>
        <span>Joyas para celebrar lo que importa. Piezas especiales, diseños a medida y atención cercana en Granada.</span>
        <div className="hero-actions">
          <button className="primary-action" type="button" onClick={() => navigate('/catalogo')}>Explorar la colección <ArrowRight size={16} aria-hidden="true" /></button>
          {whatsappUrl && <a className="hero-text-link" href={whatsappUrl} target="_blank" rel="noreferrer">Hablar con nosotros <span>↗</span></a>}
        </div>
        <div className="hero-caption"><span>01 / 03</span><span>PIEZAS PARA RECORDAR</span></div>
      </div>
      <div className="hero-image"><HeroImage key={data.home.hero_image} src={data.home.hero_image} /><span>DETALLES QUE PERMANECEN</span></div>
    </section>
    <div className="service-line"><span>DISEÑOS A MEDIDA</span><i>✦</i><span>REPARACIÓN DE JOYAS</span><i>✦</i><span>ATENCIÓN PERSONALIZADA</span></div>
    <section className="section collection-intro">
      <div className="section-heading"><p>LA COLECCIÓN</p><h2>Encuentra una pieza<br /><em>para tu historia.</em></h2></div>
      <p>Desde un detalle para todos los días hasta una creación para una ocasión especial. Descubre nuestra selección y consulta cada pieza con nosotros.</p>
    </section>
    {featured.length > 0 ? <section className="section showroom"><div className="section-heading"><p>UNA SELECCIÓN PARA TI</p><h2>Piezas destacadas</h2></div><div className="home-grid">{featured.map(product => <ProductCard key={product.id} product={product} category={data.categories.find(c => c.id === product.categoryId)} whatsappUrl={whatsappUrl} addToCart={addToCart} />)}</div><button className="wide-action" onClick={() => navigate('/catalogo')}>Ver toda la colección <ArrowRight size={16} /></button></section> :
      <section className="editorial-gallery section" aria-label="Una mirada a Joyería Rocha">
        <div className="gallery-item gallery-large"><img src="/products/joyeria-rocha-02.webp" alt="Detalle de una joya de Joyería Rocha" loading="lazy" /><span>01 / UN DETALLE ESPECIAL</span></div>
        <div className="gallery-item gallery-small"><img src="/products/joyeria-rocha-03.webp" alt="Pieza de joyería de la tienda" loading="lazy" /><span>02 / HECHO PARA TI</span></div>
        <div className="gallery-copy"><span>PIEZAS QUE CUENTAN HISTORIAS</span><h3>La belleza está<br /><em>en los detalles.</em></h3><p>Una joya puede guardar un recuerdo, celebrar un comienzo o acompañarte todos los días.</p><button type="button" onClick={() => navigate('/catalogo')}>Explorar catálogo <ArrowRight size={16} /></button></div>
      </section>}
    <section className="atelier section" id="personalizados"><div className="atelier-image"><img src="/products/joyeria-rocha-04.webp" alt="Una joya de Joyería Rocha" loading="lazy" /></div><div className="atelier-copy"><p className="eyebrow">UNA IDEA, UNA JOYA</p><h2>Imaginada por ti.<br /><em>Creada para ti.</em></h2><p>Cuéntanos qué tienes en mente. Te acompañamos con diseños personalizados, recreación de piezas y reparación de joyas.</p>{whatsappUrl && <a className="primary-action compact" href={whatsappUrl} target="_blank" rel="noreferrer"><MessageCircle size={17} /> Hablemos de tu idea</a>}<div className="atelier-location"><MapPin size={16} /> {data.home.location}</div></div></section>
    <PaymentsSection data={data} />
  </>;
}
