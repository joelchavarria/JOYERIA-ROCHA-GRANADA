import { minorUnitDivisor } from '../domain/storefront';

/** Prices are kept as integer minor units. Unknown or unsafe numeric values are never rounded. */
export function minorInteger(value: number | string): bigint | null {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : null;
  return /^\d+$/.test(value) ? BigInt(value) : null;
}
export function displayMinor(value: bigint, code: string): string {
  const divisor = minorUnitDivisor(code); const scale = BigInt(divisor); const digits = String(divisor).length - 1;
  return `${value / scale}${digits ? `.${String(value % scale).padStart(digits, '0')}` : ''}`;
}
export function parseMinor(input: string, code: string): number | null {
  const match = /^(\d{1,13})(?:[.,](\d+))?$/.exec(input.trim());
  if (!match) return null;
  const divisor = minorUnitDivisor(code); const digits = String(divisor).length - 1;
  if ((match[2]?.length ?? 0) > digits) return null;
  const minor = BigInt(match[1]) * BigInt(divisor) + BigInt((match[2] ?? '').padEnd(digits, '0') || '0');
  return minor <= 1000000000000n ? Number(minor) : null;
}
