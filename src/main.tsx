import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import { AdminApp } from "./admin/AdminApp";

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
createRoot(document.getElementById("root")!).render(<StrictMode>{isManagement ? <AdminApp /> : <App />}</StrictMode>);
