export function brandingVersion(value: unknown): number | null {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value))) return null;
  const version = Number(value);
  return Number.isSafeInteger(version) && version >= 0 ? version : null;
}

export function isBrandingConflict(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'code' in error && error.code === '22023'
    && 'message' in error && error.message === 'Brand assets changed; reload before saving';
}
