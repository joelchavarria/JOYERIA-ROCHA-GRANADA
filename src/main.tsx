import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { SharedMotionProvider } from "./components/motion/SharedMotionProvider";
import { StoreBrandingProvider } from "./features/branding/components/StoreBrandingProvider";
import "./brand.css";
import "./ui.css";
import "./styles.css";
const App = lazy(() => import("./App").then(module => ({ default: module.App })));
const AdminApp = lazy(() => import("./admin/AdminApp").then(module => ({ default: module.AdminApp })));

const isManagement = window.location.pathname === "/gestion-rocha";
if (isManagement) {
  const manifest = document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = "/gestion.webmanifest";
  document.head.appendChild(manifest);
  document.title = "Gestión · Joyería Rocha";
  if ("serviceWorker" in navigator && window.isSecureContext) {
    void navigator.serviceWorker.register("/gestion-sw.js", { scope: "/gestion-rocha" }).catch(() => {
      // The panel remains usable without offline fallback.
    });
  }
}
createRoot(document.getElementById("root")!).render(<StrictMode><SharedMotionProvider><StoreBrandingProvider><Suspense fallback={<main className="loading" role="status"><span>{isManagement ? 'Cargando administración…' : 'Cargando tienda…'}</span></main>}>{isManagement ? <AdminApp /> : <App />}</Suspense></StoreBrandingProvider></SharedMotionProvider></StrictMode>);
