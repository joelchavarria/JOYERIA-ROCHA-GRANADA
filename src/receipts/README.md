# Comprobante comercial

`Receipt` presenta un documento autorizado mediante un diálogo shadcn/ui, con logo oficial, paleta Rocha, dirección del negocio, cliente, líneas, estados y total. Los tipos están en `types.ts`; `document.ts` y `calculations.ts` comparten la validación, los importes y la fecha de Nicaragua entre pantalla y PDF.

`src/features/sales` obtiene la venta actual por ID, sus precios históricos y pagos completos bajo RLS. `toReceipt` transforma esos registros sin depender de React ni de Supabase. Solo los pagos registrados cuentan para el estado del pago; finalizar una venta no la marca automáticamente como pagada.

`hooks/useReceiptDownload.ts` carga `pdf/createReceiptPdf.ts` bajo demanda. jsPDF y AutoTable generan texto seleccionable, logo incrustado, tablas con paginación y numeración de páginas. El archivo se descarga con un nombre derivado de la referencia y se libera su URL temporal después de dar tiempo al navegador móvil para leerlo. Cerrar la vista antes de completar la preparación cancela la descarga pendiente. Un fallo permite reintentar sin crear ventas ni movimientos.

El logo se obtiene únicamente del recurso oficial servido por la aplicación. Ningún dato se envía a servicios de generación PDF, WhatsApp o Storage. El botón Imprimir permanece disponible como alternativa del navegador. La vista móvil apila los datos de cada producto para mantenerlos legibles.

Es un **comprobante comercial**, no una factura fiscal. El módulo no calcula impuestos, descuentos, cobros ni devoluciones. La dirección del negocio se toma de la configuración actual; no se afirma que sea una dirección histórica de emisión.

```bash
npm run test:receipts
```

Los tests cubren precios enteros, totales, estados de pago, datos incompletos, nombres de archivo, logo PDF y paginación. Las pruebas de navegador deben además verificar el archivo realmente descargado, su texto, presentación y reintento, sin enviar mensajes.
