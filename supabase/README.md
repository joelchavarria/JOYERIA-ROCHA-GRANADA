# Base de datos de Joyería Rocha

Los archivos SQL de `migrations/` definen el esquema, las políticas RLS, las operaciones y el bucket de fotos. En la instancia de Coolify se aplicaron las 11 migraciones disponibles, en orden, con una transacción por archivo. Su nombre, hash SHA-256 y fecha se registraron en `rocha_deploy.schema_migrations`.

**El despliegue de la aplicación no ejecuta migraciones automáticamente.** El registro anterior es específico de este despliegue; no es el registro oficial del CLI de Supabase. No hay un ejecutor de migraciones automatizado en el repositorio. Las próximas migraciones deben revisarse, respaldarse y aplicarse expresamente por un operador autorizado, comprobando antes el registro y los hashes. No se deben volver a ejecutar los archivos ya aplicados.

## Relaciones principales

- `auth.users` contiene cuentas de Supabase Auth; `private.store_admins` identifica cuáles tienen acceso de administración.
- `categories` agrupa `products`; cada producto tiene `product_variants` y hasta cuatro referencias `product_photos`.
- Cada variante guarda su precio y existencia actual; `inventory_movements` conserva los movimientos, su actor y, cuando corresponde, la venta relacionada.
- `order_requests` contiene los datos del cliente y sus líneas `order_request_lines`. Una solicitud no reserva ni descuenta inventario.
- `sales` contiene las ventas y puede enlazarse a una solicitud; `sale_lines` guarda los artículos y `payments` permite representar pagos.
- `store_settings` guarda los datos de una única tienda. Las tablas privadas auxiliares registran claves de operaciones y solicitudes para reintentos seguros.

Los montos son enteros en la unidad menor de la moneda. Las líneas de pedidos y ventas conservan nombre y precio históricos. El bucket `product-photos` es privado; la tabla `product_photos` guarda referencias a los archivos. Ver [STORAGE.md](STORAGE.md).

RLS restringe la lectura de datos administrativos y las operaciones de escritura se exponen mediante funciones autorizadas. La clave privilegiada no debe estar en el navegador. En la instancia real se probaron el aislamiento de pedidos, la autorización administrativa, las fotos y una venta rápida con inventario; esto no equivale a una auditoría completa.

## Pendiente

El endpoint público de pedidos se sirve en `/api/orders` mediante el runtime documentado en `deploy/README.md`, con validación y límites persistentes. Una consulta directa por WhatsApp no implica que exista un pedido; el formulario devuelve una referencia después de guardarlo. Faltan respaldos externos y pruebas de restauración, limpieza segura de fotos huérfanas y validación de los bytes de las imágenes en un servicio de confianza. Los pagos, devoluciones y documentos fiscales requieren completar y validar sus flujos antes de depender de ellos.

Las pruebas en `tests/` usan PGlite y una simulación parcial de Supabase; son útiles para verificar el esquema, pero no sustituyen pruebas en la instancia real ni una revisión de seguridad.
