import { useStoreBranding } from '../features/branding/hooks/useStoreBranding';
import { DEFAULT_BRANDING } from '../features/branding/domain/branding';

/** The same official artwork is used by the store and its administration. */
export function BrandLogo({ className = "", size = 68 }: { className?: string; size?: number }) {
  const brand = useStoreBranding();
  return <img className={`rocha-logo ${className}`.trim()} src={brand.logoUrl} alt={brand.name} onError={event => { if (!event.currentTarget.src.endsWith(DEFAULT_BRANDING.logoUrl)) event.currentTarget.src = DEFAULT_BRANDING.logoUrl; }} width={size} height={size} />;
}
