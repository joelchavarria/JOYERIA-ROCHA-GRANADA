import type { ReceiptLine } from "./types";

// An intentionally conservative limit keeps division into major units precise
// enough for formatting, and rejects implausible or corrupted source records.
const MAX_TOTAL_MINOR = 1_000_000_000_000;

export function calculateReceipt(lines: ReceiptLine[], currency: string) {
  if (!/^[A-Z]{3}$/.test(currency) || lines.length === 0) return null;
  let formatter: Intl.NumberFormat;
  try {
    formatter = new Intl.NumberFormat("es-NI", { style: "currency", currency });
  } catch {
    return null;
  }
  const fractionDigits = formatter.resolvedOptions().maximumFractionDigits;
  if (fractionDigits === undefined) return null;
  const divisor = 10 ** fractionDigits;
  let totalMinor = 0;
  const lineTotals: number[] = [];
  for (const line of lines) {
    if (!line.description.trim() || !Number.isSafeInteger(line.quantity) || line.quantity <= 0 ||
      !Number.isSafeInteger(line.unitPriceMinor) || line.unitPriceMinor < 0) return null;
    const subtotal = line.quantity * line.unitPriceMinor;
    if (!Number.isSafeInteger(subtotal) || subtotal > MAX_TOTAL_MINOR || totalMinor > MAX_TOTAL_MINOR - subtotal) return null;
    totalMinor += subtotal;
    lineTotals.push(subtotal);
  }
  return { lineTotals, totalMinor, format: (minor: number) => formatter.format(minor / divisor) };
}
