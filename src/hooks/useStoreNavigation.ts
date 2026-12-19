import { useEffect, useState } from "react";
import type { Route } from "../domain/storefront";
const currentRoute = (): Route => {
  if (window.location.pathname === "/catalogo") return "/catalogo";
  if (window.location.pathname === "/seleccion") return "/seleccion";
  return "/";
};
export function useStoreNavigation() {
  const [route, setRoute] = useState<Route>(currentRoute);
  useEffect(() => { const onPopState = () => setRoute(currentRoute()); window.addEventListener("popstate", onPopState); return () => window.removeEventListener("popstate", onPopState); }, []);
  const navigate = (nextRoute: Route) => { if (window.location.pathname !== nextRoute) window.history.pushState(null, "", nextRoute); setRoute(nextRoute); window.scrollTo({ top: 0, behavior: "smooth" }); };
  return { route, navigate };
}
