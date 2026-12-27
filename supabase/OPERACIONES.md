# Operaciones administrativas propuestas

La migración `202612190002_admin_operations.sql` añade dos RPC transaccionales para usuarios autenticados presentes en `private.store_admins`. No se ha aplicado en el servidor ni sustituye la configuración segura de Supabase.

- `adjust_inventory(p_request_id uuid, p_variant_id uuid, p_delta integer, p_reason text)` retorna el UUID del movimiento. Un delta positivo añade existencias; uno negativo las retira. Nunca permite existencia negativa y registra quién realizó el movimiento y el motivo.
- `register_quick_sale(p_request_id uuid, p_lines jsonb)` retorna el UUID de la venta. `p_lines` contiene objetos como `[{"variant_id":"<uuid>","quantity":2}]`. Las variantes deben existir, estar activas, tener una sola moneda y contar con existencias suficientes. El precio se obtiene de la base de datos. Cada venta crea sus líneas y movimientos en la misma transacción.

El cliente debe generar y conservar un UUID único por operación y repetirlo **con idéntico contenido y usuario** si ocurre un error de red. Reutilizar una clave con datos diferentes produce error. Las solicitudes para una venta web, cancelaciones, devoluciones, pagos, descuentos, datos del cliente y comprobantes no están implementadas por estas RPC. Los pedidos no descontarán inventario hasta que una operación autorizada registre una venta.

Las RPC bloquean las variantes para coordinar escrituras concurrentes y no conceden permisos de escritura directa sobre las tablas. Aun así, antes de producción son necesarias pruebas contra la versión y configuración reales de Supabase, llamadas con JWT y RLS reales, carreras de múltiples conexiones, integridad frente a cortes de red y revisión independiente de seguridad. También se necesita un procedimiento seguro para asignar administradores y pruebas de restauración.

Prueba aislada (PGlite con Auth simulado, no representa la plataforma completa):

```sh
npm install --prefix /tmp/joyeria-pg-validation --no-save @electric-sql/pglite@0.6.3
PGLITE_MODULE=/tmp/joyeria-pg-validation/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/admin-operations.mjs
```

## Catálogo administrativo

La migración `202612190003_catalog_operations.sql` propone estas RPC, igualmente limitadas a administradores:

- `save_product(p_id uuid, p_name text, p_slug text, p_description text, p_material text, p_category_id uuid, p_featured boolean)`: crea un borrador o actualiza los datos del producto existente, sin cambiar su estado. El slug contiene minúsculas, dígitos y guiones. Categoría y material pueden ser nulos.
- La migración `202612190016_product_code.sql` agrega `products.product_code` y la firma `save_product(..., p_featured boolean, p_product_code text)`. El código es opcional, admite hasta 120 caracteres y es único sin distinguir mayúsculas ni espacios exteriores; la firma anterior se conserva para compatibilidad.
- `save_variant(p_id uuid, p_product_id uuid, p_sku text, p_color text, p_size text, p_price_minor bigint, p_currency text, p_made_to_order boolean, p_active boolean)`: crea o edita una variante. Los montos usan unidades menores enteras; SKU, color y talla pueden ser nulos. Una variante nueva empieza con inventario cero; los cambios de existencia deben usar `adjust_inventory`. No permite mover una variante de producto ni duplicar combinaciones de color y talla del mismo producto (ignorando mayúsculas y espacios exteriores).

Cada operación requiere un UUID `p_id` estable, generado por el cliente antes del primer intento. Repetir la misma operación con el mismo UUID y valores no crea otro registro. La edición usa última escritura efectiva: un reintento tardío podría sobrescribir cambios posteriores. Es necesario agregar control de versión si habrá edición concurrente por varios usuarios.

Estas funciones **no publican productos ni suben fotos**. Aún se necesita configurar Storage, validar archivos y autorización, gestionar fotos sin huérfanos e implementar publicación transaccional con sus pruebas. La migración agrega un índice único: antes de aplicarla sobre datos existentes, revisar y resolver posibles combinaciones duplicadas. No ha sido aplicada ni probada contra Supabase real.

Prueba aislada adicional:

```sh
PGLITE_MODULE=/tmp/joyeria-pg-validation/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/catalog-operations.mjs
```

## Solicitud web y seguimiento (preparación, sin acceso público)

La migración `202612190004_order_operations.sql` añade `create_order_request(p_request_id uuid, p_customer_name text, p_customer_phone text, p_delivery_address text, p_notes text, p_lines jsonb)`. Está concedida exclusivamente a `service_role`; **no debe invocarse directamente desde el navegador**, ni debe exponerse esa clave. Debe existir un backend que verifique Turnstile y limite tasa/abuso por múltiples señales antes de invocarla, minimice y proteja los datos personales, maneje errores sin filtrar detalles, y devuelva únicamente el resultado necesario. Aún no existe ese backend ni se han configurado las protecciones. No habilitar este flujo públicamente hasta completar y verificar esos controles.

El backend debe usar un UUID de idempotencia aleatorio de alta entropía por intención de pedido y protegerlo; los reintentos deben conservar UUID y datos idénticos, incluido el orden de las líneas. El contenido de la solicitud se conserva también en una tabla privada para comprobar idempotencia: es dato personal y se necesitan política de retención y eliminación, acceso limitado y respaldos protegidos. La función valida los datos y variantes publicadas, obtiene precios de la base de datos y guarda una instantánea. No reserva ni descuenta existencias. Devuelve identificador, referencia, estado y líneas sin datos de contacto; los montos `unit_price_minor` se devuelven como cadenas para evitar pérdida de precisión. La respuesta no demuestra que se haya enviado WhatsApp.

La función administrativa `set_order_status(p_order_id uuid, p_expected_status text, p_status text)` exige administrador, bloquea el pedido y verifica el estado esperado para evitar cambios obsoletos; un reintento al estado ya alcanzado es inocuo. El cliente debe recargar ante el error de estado cambiado. Transiciones: `requested` → `in_conversation` o `cancelled`; `in_conversation` → `confirmed` o `cancelled`; `confirmed` → `in_conversation`, `cancelled` o `completed`. Finalizar requiere una venta completada vinculada; dicha operación de conversión de pedido en venta todavía no está implementada. Estados finalizados y cancelados son terminales. Los cambios de estado todavía no tienen historial de auditoría.

Prueba aislada adicional:

```sh
PGLITE_MODULE=/tmp/joyeria-pg-validation/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/order-operations.mjs
```

La simulación no prueba Turnstile, el servicio real, concurrencia entre conexiones, políticas de retención, ni la configuración de Auth o red. No se ha aplicado la migración al servidor.

## Convertir pedido confirmado en venta

La migración `202612190006_order_to_sale.sql` prepara `convert_order_to_sale(p_request_id uuid, p_order_id uuid) returns uuid`, disponible únicamente para administradores autenticados. El pedido debe estar en `confirmed`, tener líneas de una sola moneda con variantes activas y existencia suficiente. Registra la venta y sus líneas con los precios y datos capturados al crear la solicitud, descuenta existencias y guarda movimientos en una única transacción. La función bloquea el pedido y las variantes en orden estable. Un pedido solo puede tener una venta vinculada.

El cliente debe generar un `p_request_id` UUID aleatorio y conservarlo para reintentar la misma operación con el mismo administrador y pedido. Si se reintenta con la misma clave se devuelve la misma venta, sin descontar de nuevo; usar otra clave para un pedido ya convertido devuelve error. La función no cambia el estado del pedido ni registra pagos: una vez creada la venta, el administrador puede finalizar el pedido mediante `set_order_status`. Si ya no hay existencias suficientes, no se crea venta ni se descuenta inventario.

La operación presupone que las líneas de una solicitud ya creada son inmutables: aún no hay ninguna RPC para editarlas. Antes de implementar edición de pedidos es necesario diseñar su concurrencia y los cambios en la instantánea. La prueba aislada no comprueba carreras reales entre conexiones ni disponibilidad en Supabase. No se ha aplicado la migración.

```sh
PGLITE_MODULE=/tmp/joyeria-pg-validation/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/order-to-sale.mjs
```
