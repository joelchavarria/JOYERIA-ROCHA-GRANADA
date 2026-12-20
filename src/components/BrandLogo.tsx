import { ROCHA_BRAND } from '../lib/brand';

/** The same official artwork is used by the store and its administration. */
export function BrandLogo({ className = "", size = 68 }: { className?: string; size?: number }) {
  return <img className={`rocha-logo ${className}`.trim()} src={ROCHA_BRAND.logoUrl} alt="Joyería Rocha" width={size} height={size} />;
}
