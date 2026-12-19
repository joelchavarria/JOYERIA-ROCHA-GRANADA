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
- `save_variant(p_id uuid, p_product_id uuid, p_sku text, p_color text, p_size text, p_price_minor bigint, p_currency text, p_made_to_order boolean, p_active boolean)`: crea o edita una variante. Los montos usan unidades menores enteras; SKU, color y talla pueden ser nulos. Una variante nueva empieza con inventario cero; los cambios de existencia deben usar `adjust_inventory`. No permite mover una variante de producto ni duplicar combinaciones de color y talla del mismo producto (ignorando mayúsculas y espacios exteriores).

Cada operación requiere un UUID `p_id` estable, generado por el cliente antes del primer intento. Repetir la misma operación con el mismo UUID y valores no crea otro registro. La edición usa última escritura efectiva: un reintento tardío podría sobrescribir cambios posteriores. Es necesario agregar control de versión si habrá edición concurrente por varios usuarios.

Estas funciones **no publican productos ni suben fotos**. Aún se necesita configurar Storage, validar archivos y autorización, gestionar fotos sin huérfanos e implementar publicación transaccional con sus pruebas. La migración agrega un índice único: antes de aplicarla sobre datos existentes, revisar y resolver posibles combinaciones duplicadas. No ha sido aplicada ni probada contra Supabase real.

Prueba aislada adicional:

```sh
PGLITE_MODULE=/tmp/joyeria-pg-validation/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/catalog-operations.mjs
```
