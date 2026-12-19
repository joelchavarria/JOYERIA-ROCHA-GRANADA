import { Instagram } from "lucide-react";
import type { StoreData } from "../types/content";
import type { Route } from "../domain/storefront";
export function Header({
  data,
  route,
  navigate,
  cartCount,
}: {
  data: StoreData;
  route: Route;
  navigate: (route: Route) => void;
  cartCount: number;
}) {
  return (
    <header className="topbar">
      <button className="brand" type="button" onClick={() => navigate("/")} aria-label="Joyería Rocha inicio">
        <span className="brand-monogram">✧</span>
        <span className="brand-name">JOYERÍA <strong>ROCHA</strong><small>GRANADA · NICARAGUA</small></span>
      </button>
      <nav aria-label="Navegación principal">
        <button className={route === "/" ? "active" : ""} type="button" onClick={() => navigate("/")}>
          Inicio
        </button>
        <button className={route === "/catalogo" ? "active" : ""} type="button" onClick={() => navigate("/catalogo")}>
          Catálogo
        </button>
        <button type="button" className={route === "/seleccion" ? "active" : ""} onClick={() => navigate("/seleccion")}>Selección ({cartCount})</button>
        <a href="/#pagos">Pagos</a>
      </nav>
      <a className="icon-link" href={data.home.instagram} target="_blank" rel="noreferrer" aria-label="Instagram">
        <Instagram size={20} aria-hidden="true" />
      </a>
    </header>
  );
}

