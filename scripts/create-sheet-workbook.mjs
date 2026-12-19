import fs from "node:fs/promises";
import path from "node:path";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const outputDir = "/Users/jachavarria/joyeria-rocha-web/outputs/sheets";
const outputPath = path.join(outputDir, "joyeria-rocha-content.xlsx");

const driveImages = [
  ["IMG_2623.HEIC", "1ZaDTUjPQ5Lo9eiHn96BMbwr1vdeib_4-", "image/heif"],
  ["IMG_2620.HEIC", "1OWaVD5nIhi4NhxmACecvOhUFGlnLfUuM", "image/heif"],
  ["IMG_2614.HEIC", "1Y0NV9MtZKdxYqRYfu2hbTvbhEIzbMz0U", "image/heif"],
  ["IMG_2610.HEIC", "10GUuiiWbN5z1tODGAZrvxH6Fm71ZTmTX", "image/heif"],
  ["IMG_2611.HEIC", "14jWz3xCPgqsZhpqTsK8yd4eAhLGhlk8k", "image/heif"],
  ["IMG_2604.HEIC", "1sbnaVsdfkYxVYrurLF9CUGZt1tFFEBN7", "image/heif"],
  ["IMG_2609.HEIC", "1kqnLbTyB6kiWser8elrIj_npFxM1XoZn", "image/heif"],
  ["IMG_2602.HEIC", "1cTuzpGu8PatSNFG8ACKiItX1srBLcBsd", "image/heif"],
  ["IMG_2598.HEIC", "1ZYyKTV_wSf_zR4R9mgioImE1UMNR1GJG", "image/heif"],
  ["IMG_2601.HEIC", "1g8ve_FRaais0-oyow4GTw9exoloSBECX", "image/heif"],
  ["IMG_2597.HEIC", "178IxGJUDz_68TI_DCvbM2LFiiLP-9A6k", "image/heif"],
  ["IMG_2596.HEIC", "1RzhA-ai0_Gct09uB0mCGWfl7dfPsSOqr", "image/heif"],
  ["IMG_2595.HEIC", "1sgV-tPPaP-o9LQKENGcK3fy2cDmmqP4P", "image/heif"],
  ["IMG_2592.HEIC", "1M6-IWpdxdhByK6FH4U8BDitIKacQeqvn", "image/heif"],
  ["IMG_2583.HEIC", "1DQdY_DyGqBxr8M10NvsDuB0QLdsm9bVp", "image/heif"],
  ["IMG_2594.HEIC", "1dGBn_0vXNfq1FoDmtp2slvudo5ZqE3Di", "image/heif"],
  ["IMG_2586.HEIC", "1BbaUE6Y890jN3m9djctlG16ZeC8lMFsk", "image/heif"],
  ["IMG_2588.HEIC", "1sdvE4HjiseZNQWf_rvb8i_sSaRCsQXFC", "image/heif"],
  ["IMG_2581.HEIC", "1lX-2KgqtZi0Z8XNNYECLSXVHf-6wxH1T", "image/heif"],
  ["IMG_2576.HEIC", "18j0SuJwD6auiHSdaOVUQTWSBMX2AYW0P", "image/heif"],
  ["IMG_2575.HEIC", "1OE-1rSbnreA1jz3PIElZHZLuUTOBgKHC", "image/heif"],
  ["IMG_2571.HEIC", "1Nz61naewxknb8yCDI3xBJ-_pBcUiK18c", "image/heif"],
  ["IMG_2568.HEIC", "1NDVO7Fp09IknY1sroF12TZjkw-fhZsLr", "image/heif"],
  ["IMG_2508.HEIC", "1chOmhDtbf9F580wWnNCeL5akLMv2Do7g", "image/heif"],
  ["IMG_2517.HEIC", "1bHzDmRaW1uEehaqlPv_nwKTpGp1_zxVH", "image/heif"],
  ["IMG_2549.HEIC", "1Asl_smBYAeusTunTpThnr4w0EOpdUQtg", "image/heif"],
  ["IMG_2565.HEIC", "1aBLiAxS234jtrqNuwC-pz7C40s6t3e1X", "image/heif"],
  ["IMG_2554.HEIC", "1YuMR9oCOvviV0EMZeD2tpn6tH-_e3oHD", "image/heif"],
  ["IMG_2513.HEIC", "19dRmFFwDOhIpNsPWwiWO7e2tzMA1FmfH", "image/heif"],
  ["IMG_2503.HEIC", "1UCCynkz7z9pQcTnALsn2w4qiu8Rp5To_", "image/heif"],
  ["IMG_2544.HEIC", "18EiR14zaZ4q2ZyyywTZEqfwqA4ldfbTK", "image/heif"],
  ["IMG_2483.HEIC", "1QSzwB-HjHNaBhUDQHd_XiI6QSoJdiUPt", "image/heif"],
  ["IMG_2498.HEIC", "1D63ABwwFrFIz1dXqr_WRKXK0-nt451ZE", "image/heif"],
].map(([title, id, mimeType], index) => [
  `drive_${String(index + 1).padStart(2, "0")}`,
  title,
  id,
  mimeType,
  `https://drive.google.com/file/d/${id}/view?usp=drivesdk`,
  `https://drive.google.com/thumbnail?id=${id}&sz=w1600`,
]);

const sheets = [
  {
    name: "productos",
    headers: ["id", "name", "categoryId", "price", "stock", "material", "featured", "imageUrl", "description"],
    rows: [
      [
        "jr-001",
        "Anillo de graduación personalizado",
        "anillos",
        145,
        6,
        "Oro 10k / 14k",
        true,
        "/products/joyeria-rocha-01.jpg",
        "Diseño personalizado con iniciales, piedra y grabado.",
      ],
      [
        "jr-002",
        "Pulsera cubana para caballero",
        "pulseras",
        320,
        3,
        "Oro 14k",
        true,
        "/products/joyeria-rocha-02.jpg",
        "Pulsera robusta elaborada por encargo según peso deseado.",
      ],
      [
        "jr-003",
        "Dije con inicial",
        "cadenas",
        85,
        10,
        "Plata 925 / Oro laminado",
        false,
        "/products/joyeria-rocha-03.jpg",
        "Dije delicado para regalo, disponible con inicial o nombre.",
      ],
      [
        "jr-004",
        "Aretes de corazón",
        "aretes",
        58,
        12,
        "Oro laminado",
        true,
        "/products/joyeria-rocha-04.jpg",
        "Aretes livianos para uso diario con acabado brillante.",
      ],
    ],
  },
  {
    name: "categorias",
    headers: ["id", "name", "description", "order"],
    rows: [
      ["anillos", "Anillos", "Piezas de compromiso, graduación y diseños a medida.", 1],
      ["cadenas", "Cadenas", "Cadenas, dijes y conjuntos en oro y plata.", 2],
      ["pulseras", "Pulseras", "Pulseras para dama, caballero y niño.", 3],
      ["aretes", "Aretes", "Aretes clásicos, modernos y para regalo.", 4],
    ],
  },
  {
    name: "home",
    headers: ["key", "value"],
    rows: [
      ["brand", "Joyería Rocha"],
      ["eyebrow", "Artesanos y orfebres en Granada, Nicaragua"],
      ["headline", "Creamos y recreamos la joya que tienes en mente"],
      ["subheadline", "Diseños personalizados, reparación y piezas especiales en oro, plata y acabados finos."],
      ["whatsapp", "50581171182"],
      ["location", "Granada, Nicaragua"],
      ["instagram", "https://www.instagram.com/joyeria_rocha_/"],
      ["facebook", "https://www.facebook.com/profile.php?id=100046276812958&locale=es_LA"],
      ["hero_image", "/products/joyeria-rocha-04.jpg"],
      ["banner_text", "Cotiza por WhatsApp y personaliza material, peso y grabado."],
    ],
  },
  {
    name: "tema",
    headers: ["key", "value"],
    rows: [
      ["primary", "#0f0f10"],
      ["accent", "#d8ad4f"],
      ["ink", "#f7f0e5"],
      ["background", "#090909"],
      ["surface", "#171717"],
    ],
  },
  {
    name: "links_sociales",
    headers: ["platform", "label", "url"],
    rows: [
      ["Instagram", "@joyeria_rocha_", "https://www.instagram.com/joyeria_rocha_/"],
      ["Facebook", "Facebook", "https://www.facebook.com/profile.php?id=100046276812958&locale=es_LA"],
      ["WhatsApp", "Cotizar por WhatsApp", "https://wa.me/50581171182"],
    ],
  },
  {
    name: "datos_bancarios",
    headers: ["bank", "accountName", "accountNumber", "currency", "note"],
    rows: [["Banco por confirmar", "Joyería Rocha", "0000-0000-0000", "NIO / USD", "Actualizar con datos reales antes de publicar."]],
  },
  {
    name: "drive_imagenes",
    headers: ["asset", "fileName", "fileId", "mimeType", "driveViewUrl", "thumbnailUrl"],
    rows: driveImages,
  },
];

const workbook = Workbook.create();

for (const sheetConfig of sheets) {
  const sheet = workbook.worksheets.add(sheetConfig.name);
  const values = [sheetConfig.headers, ...sheetConfig.rows];
  const rowCount = values.length;
  const colCount = sheetConfig.headers.length;
  const tableRange = sheet.getRangeByIndexes(0, 0, rowCount, colCount);
  tableRange.values = values;

  const header = sheet.getRangeByIndexes(0, 0, 1, colCount);
  header.format.fill = { color: "#211a16" };
  header.format.font = { color: "#FFFFFF", bold: true };
  header.format.rowHeightPx = 28;
  tableRange.format.borders = { preset: "outside", style: "thin", color: "#D6C7B5" };
  tableRange.format.autofitColumns();
  sheet.freezePanes.freezeRows(1);
  sheet.showGridLines = false;

  if (sheetConfig.name === "productos") {
    sheet.getRange("D2:D100").setNumberFormat('"$"#,##0.00');
    sheet.getRange("E2:E100").setNumberFormat("#,##0");
  }
}

await fs.mkdir(outputDir, { recursive: true });

const summary = await workbook.inspect({
  kind: "sheet,table",
  maxChars: 4000,
  tableMaxRows: 4,
  tableMaxCols: 8,
});
console.log(summary.ndjson);

const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 50 },
  summary: "final formula error scan",
});
console.log(errors.ndjson);

const preview = await workbook.render({ sheetName: "productos", autoCrop: "all", scale: 1, format: "png" });
await fs.writeFile(path.join(outputDir, "productos-preview.png"), new Uint8Array(await preview.arrayBuffer()));

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
console.log(outputPath);
