import { ShoppingBag } from "lucide-react";
import type { Route } from "../domain/storefront";
export function Header({
  route,
  navigate,
  cartCount,
}: {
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
      </nav>
      <button className={`header-cart${route === "/seleccion" ? " active" : ""}`} type="button" onClick={() => navigate("/seleccion")} aria-label={`Ver carrito (${cartCount})`} title="Ver carrito">
        <ShoppingBag size={21} aria-hidden="true" /><span aria-hidden="true">{cartCount}</span>
      </button>
    </header>
  );
}

