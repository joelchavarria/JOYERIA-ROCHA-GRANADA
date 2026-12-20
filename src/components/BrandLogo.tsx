/** The same official artwork is used by the store and its administration. */
export function BrandLogo({ className = "", size = 68 }: { className?: string; size?: number }) {
  return <img className={`rocha-logo ${className}`.trim()} src="/brand/joyeria-rocha-logo.webp" alt="Joyería Rocha" width={size} height={size} />;
}
