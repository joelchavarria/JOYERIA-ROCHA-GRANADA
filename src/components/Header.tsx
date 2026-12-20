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
        <img className="brand-logo" src="/brand/joyeria-rocha-logo.webp" alt="Joyería Rocha" width={104} height={104} />
      </button>
      <nav aria-label="Navegación principal">
        <button className={route === "/" ? "active" : ""} aria-current={route === "/" ? "page" : undefined} type="button" onClick={() => navigate("/")}>
          Inicio
        </button>
        <button className={route === "/catalogo" ? "active" : ""} aria-current={route === "/catalogo" ? "page" : undefined} type="button" onClick={() => navigate("/catalogo")}>
          Catálogo
        </button>
        <button type="button" className={route === "/seleccion" ? "active" : ""} aria-current={route === "/seleccion" ? "page" : undefined} onClick={() => navigate("/seleccion")}>Selección ({cartCount})</button>
        <a href="/#servicios">Servicios</a>
      </nav>
      <a className="icon-link" href={data.home.instagram} target="_blank" rel="noreferrer" aria-label="Instagram">
        <Instagram size={20} aria-hidden="true" />
      </a>
    </header>
  );
}

