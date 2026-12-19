import Papa from "papaparse";

type CsvValue = string | number | boolean | null | undefined;

const toNumber = (value: CsvValue) => {
  const normalized =
    typeof value === "string"
      ? value.replace(/[^\d.-]/g, "")
      : value;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toBoolean = (value: CsvValue) => {
  if (typeof value === "boolean") return value;
  return String(value ?? "").trim().toLowerCase() === "true";
};

export async function loadCsv<T>(
  url: string | undefined,
  fallback: T[],
  mapper: (row: Record<string, CsvValue>) => T,
): Promise<T[]> {
  if (!url) return fallback;

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`CSV request failed: ${response.status}`);
    const csvText = await response.text();
    const looksLikeGoogleLogin =
      csvText.trimStart().startsWith("<!DOCTYPE html>") ||
      csvText.includes("accounts.google.com") ||
      csvText.includes("Debes acceder para ver este contenido");

    if (looksLikeGoogleLogin) {
      throw new Error("Google Sheets returned a login page instead of CSV. Publish the sheet as CSV or use an API proxy.");
    }

    const parsed = Papa.parse<Record<string, CsvValue>>(csvText, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: true,
      transformHeader: (header) => header.trim(),
    });

    if (parsed.errors.length) throw new Error(parsed.errors[0]?.message ?? "CSV parse error");
    return parsed.data.flatMap((row) => {
      const mapped = mapper(row);
      return mapped ? [mapped] : [];
    });
  } catch (error) {
    console.warn("Using fallback data because CSV could not be loaded", error);
    return fallback;
  }
}

export const csvNumber = toNumber;
export const csvBoolean = toBoolean;
export const csvText = (value: CsvValue) => String(value ?? "").trim();
