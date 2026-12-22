import { createContext, useContext } from 'react';
import { DEFAULT_BRANDING, type StoreBranding } from '../domain/branding';
export const StoreBrandingContext = createContext<StoreBranding>(DEFAULT_BRANDING);
export const useStoreBranding = () => useContext(StoreBrandingContext);
