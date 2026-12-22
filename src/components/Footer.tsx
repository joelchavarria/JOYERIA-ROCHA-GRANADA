import { Facebook, Instagram, Link, MapPin, MessageCircle } from "lucide-react";
import { useStoreBranding } from "../features/branding/hooks/useStoreBranding";
import type { StoreData } from "../types/content";

function SocialIcon({ platform }: { platform: string }) {
  const Icon = { instagram: Instagram, facebook: Facebook, whatsapp: MessageCircle }[platform.trim().toLowerCase()] ?? Link;
  return <Icon size={20} strokeWidth={1.7} aria-hidden="true" />;
}

export function Footer({ data }: { data: StoreData }) {
  const brand = useStoreBranding();
  const address = data.home.location?.trim();
  const normalizedAddress = address?.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const showAddress = address && normalizedAddress !== "granadanicaragua";
  return <footer className="site-footer">
    <div className="footer-brand"><strong>{brand.name}</strong><span>Granada, Nicaragua</span></div>
    {showAddress && <address className="footer-address" aria-label="Dirección de la tienda"><MapPin size={19} aria-hidden="true" /><span>{address}</span></address>}
    <nav className="footer-socials" aria-label="Redes sociales">
      {data.socials.map(social => <a key={social.url} href={social.url} target="_blank" rel="noreferrer" aria-label={`Visitar ${social.platform}`} title={social.platform}><SocialIcon platform={social.platform} /></a>)}
    </nav>
    <small className="footer-copyright">© {new Date().getFullYear()} {brand.name}. Todos los derechos reservados.</small>
  </footer>;
}
