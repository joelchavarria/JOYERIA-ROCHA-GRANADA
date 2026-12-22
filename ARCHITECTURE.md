# Arquitectura de Joyería Rocha

## Decisiones actuales

React + TypeScript + Vite sigue siendo la base. Tailwind CSS 4, shadcn/ui y Motion se integran en esa aplicación; no requieren una migración a Next.js. Next.js se evaluaría para un proyecto de renderizado de páginas públicas en servidor, metadatos de productos y posicionamiento. Cambiar únicamente el empaquetador no aporta esas funciones por sí solo: sería necesario diseñar también las rutas, lecturas en servidor, caché y despliegue.

Referencias: [shadcn/ui con Vite](https://ui.shadcn.com/docs/installation/vite), [migración de Vite a Next.js](https://nextjs.org/docs/app/guides/migrating/from-vite), [accesibilidad de Motion](https://motion.dev/docs/react-accessibility).

## Capas y dependencias

```mermaid
flowchart LR
  UI[Componentes React] --> Hooks[Hooks de aplicación]
  Hooks --> Contract[Contrato SalesRepository]
  Adapter[Adaptador Supabase] -. implementa .-> Contract
  Adapter --> DB[Auth y PostgreSQL con RLS]
  Adapter --> Domain[Dominio: validación e importes]
  UI --> Preview[Vista del comprobante]
  UI --> Download[Hook de descarga]
  Download --> Export[Generación local PDF]
  Export --> Domain
```

| Carpeta | Responsabilidad |
| --- | --- |
| `src/pages`, `src/components` | Pantallas y piezas de la tienda pública |
| `src/api`, `src/hooks`, `src/domain` | Adaptadores públicos, estado del catálogo/carrito y reglas compartidas |
| `src/features/sales/api` | Lecturas autorizadas, resultados completos y RPC de registro de pago |
| `src/features/sales/domain` | Importes, saldos, contratos, documento e intento persistido de pago |
| `src/features/sales/hooks` | Carga, cancelación de lecturas, envío y recuperación de pagos |
| `src/features/sales/components` | Historial de ventas, diálogo de pagos y composición del comprobante |
| `src/receipts` | Modelo, validación y presentación del comprobante |
| `src/receipts/hooks`, `src/receipts/pdf` | Descarga, generación paginada e incorporación del logo oficial |
| `src/components/ui` | Componentes shadcn/ui compartidos; sin llamadas a Supabase |
| `src/components/motion` | Comportamiento de animaciones reutilizable |
| `src/lib/supabase` | Cliente autenticado único, sin claves privilegiadas |
| `src/admin` | Composición del panel y módulos administrativos existentes |
| `deploy`, `supabase` | API de pedidos, despliegue, esquema, políticas y transacciones |

La extracción se realizó en Ventas y Comprobantes; los demás módulos administrativos pueden adoptar el mismo patrón gradualmente. No hay capas vacías ni un repositorio genérico que oculte las operaciones comerciales.

## Invariantes comerciales y de privacidad

- Los importes son enteros en unidades menores. El dominio valida límites, cantidades y total antes de presentar o exportar.
- Un comprobante utiliza `sale_lines`, no el precio actual del catálogo. Recarga la cabecera por ID y toma nombre/dirección/contacto de los ajustes actuales.
- Solo los pagos con estado `recorded` cuentan. Venta finalizada y pago recibido son estados independientes; una venta anulada no implica un reembolso.
- Un pago recibido puede ser parcial o completar el saldo, en efectivo o transferencia. `Pendiente` indica saldo mayor que cero y `Pagado` saldo cero; el comprobante conserva tanto el total histórico como el pagado y el saldo.
- `register_sale_payment` autoriza al administrador, bloquea la venta y compara el importe con el saldo en PostgreSQL. No modifica existencias, movimientos, líneas ni estado de la venta.
- La UUID y el contenido normalizado del pago se registran en `private.operation_requests` dentro de la misma transacción. Reintentar la misma operación devuelve el mismo pago; otra cuenta o contenido no puede reutilizar su UUID. Los rechazos revierten también el registro de operación.
- Si la API no entrega todas las líneas o pagos, no se genera un comprobante parcial.
- RLS y las transacciones siguen en PostgreSQL. Ocultar una ruta o un botón no concede ni reemplaza permisos.
- El PDF se crea en memoria al solicitarlo. El motor se carga por separado; no hay envío del documento a servicios externos ni almacenamiento público de datos del cliente.
- React escapa los textos de la vista. El generador usa texto y tablas PDF, sin interpretar HTML de productos o clientes.

## Recuperación de un pago sin confirmación

`paymentAttempt.ts` conserva un único intento pendiente por administrador en `localStorage`, bajo `rocha-payment-attempt-v1:<actorId>`. Incluye UUID, venta, moneda, monto, método y referencia normalizados; el contenido de una UUID pendiente es inmutable. `usePayments` persiste y relee el intento antes de llamar al servidor. Si el almacenamiento falla, no envía un pago sin seguimiento. Web Locks serializa la creación del intento entre pestañas cuando el navegador lo ofrece.

Si hay un error de red, tiempo de espera, autenticación o confirmación inválida, se mantiene la referencia y se vuelve a consultar el saldo. La acción de reintento usa exactamente la misma UUID y contenido con la cuenta original. Una respuesta satisfactoria permite retirar el intento local; el código verifica que se haya retirado. Un rechazo definitivo de validación del servidor (`22023`) también permite liberar ese intento porque su transacción no creó el pago. Los errores de autorización (`42501`) no se tratan como una confirmación.

Si el intento local está dañado o no puede recuperarse, se bloquea el registro de otro pago. La recuperación requiere que un administrador autorizado contraste la UUID, su actor y contenido en `private.operation_requests`, el pago asociado y el saldo real. Se debe conservar la referencia y recuperar el mismo contenido para confirmar el resultado; no borrar claves ni registros de idempotencia como atajo. El módulo no ejecuta transferencias ni envía mensajes, y no implementa reembolsos o anulación de pagos.

## Interfaz y evolución

El tema vino/perla se comparte entre tienda, panel, controles y PDF. Tailwind se incorpora sin un reset global que cambie los formularios existentes. Las animaciones son breves y respetan movimiento reducido. Los controles nuevos deben conservar foco visible, tamaño táctil y lectura a 320 px.

Para agregar un caso de uso de ventas: definir primero el contrato y las reglas puras, implementarlo en el adaptador, conectarlo mediante el hook y presentar sus estados con componentes. Las pruebas deben verificar importes, permisos, reintentos y resultados del usuario, evitando repetir la implementación en el test.

## Identidad editable

`src/features/branding` separa dominio (rutas y URLs permitidas), consulta pública, contexto compartido y editor administrativo. `StoreBrandingProvider` carga solo nombre y referencias públicas; actualiza las vistas tras guardar y al volver a la pestaña. El adaptador público usa la clave anónima, nunca la sesión administrativa. Logo y portada tienen valores oficiales predeterminados cuando no se han configurado imágenes.

Los archivos se decodifican y comprimen localmente a WebP o JPEG, con máximo 512 KiB. Se suben a rutas UUID inmutables del bucket público `store-branding`. La función administrativa publica ambas referencias con control de versión y conserva los ajustes privados. Un conflicto obliga a cargar la versión guardada; una respuesta perdida permite reintentar exactamente el mismo guardado. Los borradores se mantienen en memoria mientras la página siga abierta.

El comprobante consulta el logo actual de `store_settings` y construye su URL a partir del origen de Supabase configurado y una ruta permitida. El exportador PDF admite únicamente ese objeto o el logo oficial local, conserva proporciones y nunca descarga URLs arbitrarias. El nombre y la dirección también corresponden a los ajustes actuales.
