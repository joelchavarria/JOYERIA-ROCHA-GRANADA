import { ShoppingBag } from "lucide-react";
import { useStoreBranding } from "../features/branding/hooks/useStoreBranding";
import { BrandLogo } from "./BrandLogo";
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
  const brand = useStoreBranding();
  return (
    <header className="topbar">
      <button className="brand" type="button" onClick={() => navigate("/")} aria-label={`${brand.name} inicio`}>
        <BrandLogo className="brand-logo" />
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

