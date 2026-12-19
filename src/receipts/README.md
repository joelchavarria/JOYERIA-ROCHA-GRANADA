# Comprobante comercial

`Receipt` es un componente de presentación aislado. Recibe `business` y `sale` (tipos en `types.ts`) desde una venta ya autorizada y cargada por el panel. Los valores monetarios son enteros en la unidad menor de `sale.currency`; el componente calcula los importes con límites y muestra un error si faltan datos o son inválidos. La divisa y sus decimales se formatean con `Intl.NumberFormat`.

```tsx
import { Receipt } from "../receipts/Receipt";

// business y sale provienen de la lectura autorizada de datos reales.
<Receipt business={business} sale={sale} onClose={closeReceipt} />
```

El botón invoca `window.print()`; el usuario puede seleccionar su impresora o la opción del navegador de guardar como PDF. No guarda datos, no crea archivos por su cuenta y no envía mensajes. Montar una sola vista de comprobante al imprimir. La hoja de impresión oculta el resto de la página mientras el comprobante está montado.

Es un **comprobante comercial**, no una factura fiscal. Antes de integrarlo debe verificarse que los importes guardados en la venta correspondan a los precios históricos, y probar impresión en los navegadores que utilizará la tienda. El componente no calcula impuestos, descuentos, pagos ni saldos; estos requieren contratos adicionales. No cargar imágenes privadas desde una URL pública sin la autorización correspondiente.
