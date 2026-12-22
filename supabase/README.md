# Base de datos de Joyería Rocha

Los archivos SQL de `migrations/` definen el esquema, las políticas RLS, las operaciones y el bucket de fotos. En la instancia de Coolify se aplicaron las **14 migraciones disponibles**, hasta `202612190015_store_branding.sql`, con una transacción por archivo. La numeración no contiene un archivo `009`. Su nombre, hash SHA-256 y fecha se registraron en `rocha_deploy.schema_migrations`.

La migración `014` se aplicó expresamente por el operador y quedó registrada con SHA-256 `9f22477b1385a8923c7f71d3371ecbf5afa9ea5998b9fcd739e14157f9fb1104`. Su aplicación no implica por sí sola que se haya completado una prueba comercial en producción; los resultados observados se documentan por separado en [VERIFICATION.md](../deploy/VERIFICATION.md).

**El despliegue de la aplicación no ejecuta migraciones automáticamente.** El registro anterior es específico de este despliegue; no es el registro oficial del CLI de Supabase. No hay un ejecutor de migraciones automatizado en el repositorio. Las próximas migraciones deben revisarse, respaldarse y aplicarse expresamente por un operador autorizado, comprobando antes el registro y los hashes. No se deben volver a ejecutar los archivos ya aplicados.

## Relaciones principales

- `auth.users` contiene cuentas de Supabase Auth; `private.store_admins` identifica cuáles tienen acceso de administración.
- `categories` agrupa `products`; cada producto tiene `product_variants` y hasta cuatro referencias `product_photos`.
- Cada variante guarda su precio y existencia actual; `inventory_movements` conserva los movimientos, su actor y, cuando corresponde, la venta relacionada.
- `order_requests` contiene los datos del cliente y sus líneas `order_request_lines`. Una solicitud no reserva ni descuenta inventario.
- `sales` contiene las ventas y puede enlazarse a una solicitud; `sale_lines` guarda los artículos y `payments` registra pagos parciales o completos, con método, referencia opcional y actor `created_by`.
- `store_settings` guarda los datos de una única tienda. Las tablas privadas auxiliares registran claves de operaciones y solicitudes para reintentos seguros.

Los montos son enteros en la unidad menor de la moneda. Las líneas de pedidos y ventas conservan nombre y precio históricos. El bucket `product-photos` es privado; la tabla `product_photos` guarda referencias a los archivos. Ver [STORAGE.md](STORAGE.md).

RLS restringe la lectura de datos administrativos y las operaciones de escritura se exponen mediante funciones autorizadas. La clave privilegiada no debe estar en el navegador. En la instancia real se probaron el aislamiento de pedidos, la autorización administrativa, las fotos y una venta rápida con inventario; esto no equivale a una auditoría completa.

## Registro de pagos

`public.register_sale_payment(p_request_id uuid, p_sale_id uuid, p_amount_minor bigint, p_method text, p_reference text default null)` devuelve la UUID del pago. Solo una cuenta autenticada presente en `private.store_admins` puede ejecutarla. Los métodos admitidos son `cash` y `bank_transfer`; el importe debe ser positivo, no mayor que `1_000_000_000_000` unidades menores y no superar el saldo. La referencia se recorta y admite hasta 120 caracteres; una referencia vacía se guarda como `null`.

La función exige una venta `completed`, bloquea su fila con `FOR UPDATE` y calcula el total desde las líneas históricas y el pagado desde registros `recorded`. La suma usa `numeric` para evitar desbordamientos. Dos claves que compiten por el mismo saldo se serializan; no pueden registrar un exceso. Los pagos anulados no cuentan para el saldo. El registro de un pago no cambia inventario, movimientos, líneas ni estado de venta.

La idempotencia se guarda en `private.operation_requests`: actor, operación `register_sale_payment`, contenido normalizado y UUID de resultado. Reintentar la misma clave devuelve ese resultado, incluso si el saldo ya quedó en cero. Cambiar actor o contenido se rechaza. Cualquier excepción revierte la escritura del pago y su registro de operación. RLS y las políticas de lectura existentes se mantienen; las escrituras directas de clientes sobre `payments` permanecen revocadas.

La migración añade `payments.reference`, `payments.created_by` y el índice `(sale_id, status)`. `created_by` referencia `auth.users` con `ON DELETE SET NULL` para conservar el pago si se elimina una cuenta; la trazabilidad de idempotencia tiene además su propia referencia de actor. No existe todavía una operación administrativa de reembolso o anulación del pago.

## Pruebas de pagos

`tests/payment-operations.py` ejecuta PostgreSQL real en una base vacía y desechable. Reutiliza las protecciones de `order-concurrency.py`: puede usar un contenedor de pruebas sin puertos publicados y con etiqueta `com.rocha.disposable-test=true`, o crear una base separada dentro de un contenedor existente con `--temporary-database`. En ese segundo modo no crea ni modifica roles compartidos y no aplica el esquema en la base de producción; elimina la base temporal al terminar.

```bash
python3 supabase/tests/payment-operations.py --container rocha-test-postgres
# Alternativa autorizada: agregar --temporary-database al usar un contenedor PostgreSQL existente.
```

La suite aislada aprobó efectivo parcial más transferencia de saldo, reintentos simultáneos con la misma UUID, competencia entre UUID distintas, colisiones de actor/contenido, importes y estados inválidos, rechazo de cuentas sin autorización y protección RLS. Compara antes y después las existencias, movimientos, estados de venta y líneas completas para confirmar que registrar pagos no los modifica. Verifica además que un rechazo no deje pagos ni claves de operación parciales. No envía mensajes a WhatsApp.

## Trabajo restante

El endpoint público de pedidos se sirve en `/api/orders` mediante el runtime documentado en `deploy/README.md`, con validación y límites persistentes. Una consulta directa por WhatsApp no implica que exista un pedido; el formulario devuelve una referencia después de guardarlo. Faltan reembolsos y anulación de pagos desde el panel, documentos fiscales, respaldos externos y pruebas de restauración, limpieza segura de fotos huérfanas y validación de los bytes de las imágenes en un servicio de confianza.

Otras pruebas en `tests/` usan PGlite y una simulación parcial de Supabase. Tanto estas como las pruebas PostgreSQL aisladas verifican casos concretos; no sustituyen una prueba del flujo desplegado ni una revisión integral de seguridad.

## Logo y portada

La migración `202612190015_store_branding.sql` se aplicó manualmente con respaldo previo y hash `b781ec1af0175ccb2bd64c8dc502a1613c793b3550f87512311477065a0ab5b8`. Añade `store_settings.cover_path` y `branding_version`, y utiliza `logo_path` existente.

`public_store_branding()` publica únicamente nombre, rutas de logo/portada y versión. No expone dirección, WhatsApp, información bancaria ni usuarios. `save_store_branding()` comprueba autorización, existencia de objetos y versión; cambia únicamente las referencias de imágenes. El guardado existente de datos del negocio conserva esas referencias.

El bucket público `store-branding` contiene imágenes destinadas a mostrarse en la web: WebP/JPEG, máximo 524288 bytes, nombres UUID bajo `logo/` o `cover/`. La descarga de esas imágenes es pública; listar/subir requiere administración y no se permite sobrescribir objetos. El administrador solo puede eliminar archivos sin referencias activas; publicación y eliminación se serializan para evitar referencias rotas. Las fotos de productos permanecen en su bucket privado independiente.

`tests/store-branding.py` usa el mismo ejecutor PostgreSQL aislado que las pruebas de pagos. Verifica permisos, campos publicados, versiones, reintentos, rechazo de sobrescritura y concurrencia entre publicación/eliminación. Sus tablas de Storage simulan metadatos; la comprobación de la API HTTP se realiza aparte.
