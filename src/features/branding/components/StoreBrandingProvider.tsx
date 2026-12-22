import { useEffect, useState, type ReactNode } from 'react';
import { loadPublicBranding } from '../api/publicBranding';
import { DEFAULT_BRANDING, type StoreBranding } from '../domain/branding';
import { StoreBrandingContext } from '../hooks/useStoreBranding';

export function StoreBrandingProvider({ children }: { children: ReactNode }) {
  const [brand, setBrand] = useState<StoreBranding>(DEFAULT_BRANDING);
  useEffect(() => {
    let controller: AbortController | undefined;
    const refresh = () => {
      controller?.abort(); controller = new AbortController();
      const current = controller;
      void loadPublicBranding(current.signal).then(value => { if (!current.signal.aborted) setBrand(value); }).catch(() => {
        // A temporary network failure must not replace a previously loaded identity.
      });
    };
    const changed = () => { refresh(); try { localStorage.setItem('rocha-branding-update', String(Date.now())); } catch { /* Focus still refreshes other tabs. */ } };
    const storage = (event: StorageEvent) => { if (event.key === 'rocha-branding-update') refresh(); };
    refresh(); window.addEventListener('focus', refresh); window.addEventListener('rocha:branding-updated', changed); window.addEventListener('storage', storage);
    return () => { controller?.abort(); window.removeEventListener('focus', refresh); window.removeEventListener('rocha:branding-updated', changed); window.removeEventListener('storage', storage); };
  }, []);
  useEffect(() => {
    document.title = window.location.pathname === '/gestion-rocha' ? `Gestión · ${brand.name}` : brand.name;
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (icon) { icon.href = brand.logoUrl; icon.removeAttribute('type'); }
  }, [brand]);
  return <StoreBrandingContext.Provider value={brand}>{children}</StoreBrandingContext.Provider>;
}
