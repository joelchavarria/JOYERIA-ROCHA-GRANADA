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
