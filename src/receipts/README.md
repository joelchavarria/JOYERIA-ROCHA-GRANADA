# Comprobante comercial

`Receipt` presenta un documento autorizado mediante un diálogo shadcn/ui, con logo oficial, paleta Rocha, dirección del negocio, cliente, líneas, estados, total, pagado y saldo. Los tipos están en `types.ts`; `document.ts` y `calculations.ts` comparten la validación, los importes y la fecha de Nicaragua entre pantalla y PDF.

`src/features/sales` obtiene la venta actual por ID, sus precios históricos y pagos completos bajo RLS. `toReceipt` transforma esos registros sin depender de React ni de Supabase. Solo los pagos con estado `recorded` cuentan: un pago parcial mantiene el comprobante **Pendiente** y el pago del saldo completo lo deja **Pagado**. Finalizar una venta no la marca automáticamente como pagada, y una venta anulada no implica un reembolso.

El panel registra efectivo y transferencias mediante la operación autorizada `register_sale_payment`, separada de la confirmación de venta. Registrar un pago no vuelve a descontar inventario. Después de consultar nuevamente la venta, el comprobante y su PDF reflejan los importes registrados y el saldo. Los importes se calculan en unidades menores enteras; no se redondea la entrada para aceptar un pago excesivo.

`hooks/useReceiptDownload.ts` carga `pdf/createReceiptPdf.ts` bajo demanda. jsPDF y AutoTable generan texto seleccionable, logo incrustado, tablas con paginación y numeración de páginas. El archivo se descarga con un nombre derivado de la referencia y se libera su URL temporal después de dar tiempo al navegador móvil para leerlo. Cerrar la vista antes de completar la preparación cancela la descarga pendiente. Un fallo permite reintentar sin crear ventas ni movimientos.

El logo se obtiene del recurso oficial local o de la imagen configurada en el bucket `store-branding` del origen Supabase autorizado. La URL se valida antes de descargar y se conserva la proporción al incorporarla. Ningún dato se envía a servicios de generación PDF, WhatsApp o Storage. El botón Imprimir permanece disponible como alternativa del navegador. La vista móvil apila los datos de cada producto para mantenerlos legibles.

Es un **comprobante comercial**, no una factura fiscal. El módulo de documentos no registra cobros: presenta los pagos guardados por Ventas. No calcula impuestos o descuentos ni tramita devoluciones; tampoco inicia transferencias bancarias. La dirección del negocio se toma de la configuración actual; no se afirma que sea una dirección histórica de emisión. Reembolsos y anulación de pagos desde el panel requieren operaciones independientes.

Un intento de pago sin confirmación conserva su UUID y contenido bajo el administrador que lo inició. Antes de emitir otro pago se debe recuperar o reintentar esa misma operación; no borrar claves ni descartar referencias para eludir el bloqueo. Véase [recuperación de pagos](../../ARCHITECTURE.md#recuperación-de-un-pago-sin-confirmación).

```bash
npm run test:receipts
```

Los tests cubren precios enteros, saldo parcial y completo, pagos anulados, importes inválidos, intentos persistidos por actor, UUID inmutable, fallos de almacenamiento, datos incompletos, nombres de archivo, logo PDF y paginación. `supabase/tests/payment-operations.py` comprueba autorización, concurrencia e inventario intacto en PostgreSQL aislado. Las pruebas de navegador deben además verificar el archivo realmente descargado, su texto, presentación y reintento, sin enviar mensajes.
