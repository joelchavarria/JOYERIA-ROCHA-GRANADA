import { Gem } from "lucide-react";
import type { CSSProperties } from "react";
import { useStoreData } from "./hooks/useStoreData";
import { useStoreNavigation } from "./hooks/useStoreNavigation";
import { useSelection } from "./hooks/useSelection";
import { Header } from "./components/Header";
import { Footer } from "./components/Footer";
import { HomePage } from "./pages/HomePage";
import { CatalogPage } from "./pages/CatalogPage";
import { CartPage } from "./pages/CartPage";
import { ManagementPreview } from "./ManagementPreview";
import { whatsappUrl as makeWhatsappUrl } from "./domain/publicContact";
export function App() {
  const data = useStoreData();
  const { route, navigate } = useStoreNavigation();
  const { cart, setCart, addToCart } = useSelection(data?.catalogError ? undefined : data?.products);

  if (!data) {
    return (
      <main className="loading" role="status">
        <Gem aria-hidden="true" />
        <span>Cargando tienda...</span>
      </main>
    );
  }

  if (import.meta.env.DEV && window.location.pathname === "/gestion-vista-previa") {
    return <ManagementPreview data={data} />;
  }

  const whatsappUrl = makeWhatsappUrl(data.home.whatsapp);
  const appStyle = {
    "--primary": data.theme.primary,
    "--accent": data.theme.accent,
    "--ink": data.theme.ink,
    "--bg": data.theme.background,
    "--surface": data.theme.surface,
  } as CSSProperties;

  return (
    <main className="storefront" style={appStyle}>
      <Header route={route} navigate={navigate} cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)} />
      {route === "/seleccion" ? (
        <CartPage cart={cart} setCart={setCart} navigate={navigate} whatsappUrl={whatsappUrl} catalogUnavailable={data.catalogError} />
      ) : route === "/catalogo" ? (
        <CatalogPage data={data} whatsappUrl={whatsappUrl} navigate={navigate} addToCart={addToCart} cart={cart} />
      ) : (
        <HomePage data={data} whatsappUrl={whatsappUrl} navigate={navigate} />
      )}
      <Footer data={data} />
    </main>
  );
}

