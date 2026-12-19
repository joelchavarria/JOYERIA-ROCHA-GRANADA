# Fotos de productos: diseño inicial

La migración `202612190005_product_photo_storage.sql` crea/configura el bucket **privado** `product-photos`. Una foto se identifica por una ruta con UUID en minúsculas y extensión admitida:

`products/<uuid-producto>/<uuid-foto>.jpg|jpeg|png|webp`

`product_photos.storage_path` contiene exactamente esa ruta y el UUID de la ruta debe coincidir con `product_id`. Tras aplicar la migración `202612190012_photo_size.sql`, el bucket limita cada nueva subida a 512 KiB y acepta MIME `image/jpeg`, `image/png` e `image/webp`. El panel comprime las fotos antes de subirlas, con un objetivo de 300 KiB y dimensión máxima de 1600 píxeles. Los objetos existentes no se recomprimen automáticamente. La base mantiene las posiciones del 1 al 4 y exige al menos una referencia antes de publicar.

La lectura anónima de `storage.objects` se permite solo cuando el archivo está registrado y el producto publicado. El bucket no es público: un cliente puede pedir la descarga usando la clave publicable y las políticas RLS. Las cuentas administradoras inscritas en `private.store_admins` pueden leer y subir objetos con nombres válidos para productos existentes. La política no permite sobrescrituras. La migración 007 deshabilita el borrado por usuarios, incluso de objetos sin referencia, hasta disponer de una limpieza segura contra concurrencia. No hay permisos de Storage otorgados en esta migración: Supabase debe conservar sus grants y RLS normales.

Para reemplazar una foto, se sube un archivo con un UUID nuevo y se cambian las referencias mediante una transacción autorizada. El archivo anterior permanece almacenado aunque se desvincule. El almacenamiento y la base no participan en una misma transacción: se necesita un proceso de confianza aún no implementado, con protección frente a carreras, para limpiar huérfanos y reconciliar archivos faltantes.

## Pendiente antes de utilizar con clientes reales

- Las políticas y la validación del bucket **no garantizan** que la imagen declarada sea una imagen válida, ni limitan a cuatro los archivos físicos subidos sin registrar. Un servicio de confianza debe inspeccionar/decodificar la imagen, aplicar límites de tamaño y dimensiones, controlar abuso y coordinar subida, alta y limpieza. La restricción de cuatro se aplica a las referencias, no a objetos huérfanos.
- La RPC de registro comprueba la existencia de metadatos del objeto, pero eso no prueba que los bytes estén sanos o disponibles. Se requiere verificar descargas y reconciliar fallos del almacenamiento real.
- Una URL firmada emitida mientras un producto está publicado puede seguir funcionando hasta que expire aunque se despublique el producto. Si la retirada inmediata es requisito, debe servir las imágenes un proxy controlado que valide el estado en cada solicitud, sin URLs firmadas persistentes.
- Probar migraciones y políticas en la versión exacta de Supabase desplegada, incluidas descargas reales anónimas/autenticadas, denegación de otros buckets y borradores, límites de MIME/tamaño y condiciones de carrera. Configurar respaldos independientes de los objetos y de la base.
- Las operaciones propuestas por la migración 007 todavía necesitan pruebas reales; falta también un procedimiento seguro para asignar administradores.

## Referencias y publicación

La migración `202612190007_photo_operations.sql` prepara las RPC de administrador `set_product_photos(p_product_id uuid, p_expected_paths text[], p_storage_paths text[])` y `set_product_publication(p_product_id uuid, p_expected_status text, p_publish boolean)`. La primera recibe la lista completa de rutas en orden, de 0 a 4, y comprueba ruta y objeto de Storage. La segunda cambia entre `draft` y `published`; para publicar se necesita al menos una foto. Ambas bloquean el producto, admiten reintentos al mismo estado y rechazan versiones anteriores con SQLSTATE `40001`. Las fotos existentes conservan sus IDs al reordenarse. Ninguna RPC elimina archivos.

Antes de producción debe existir validación de imagen real por un servicio de confianza: la autorización de subida, la extensión, MIME y la existencia de metadatos no verifican que los bytes sean una imagen segura. Se deben probar descargas, publicación concurrente, versiones obsoletas y limpieza contra el Storage real.

## Prueba aislada

Después de instalar PGlite como se indica en `README.md`, ejecutar:

```sh
PGLITE_MODULE=/tmp/joyeria-pg-validation/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/isolated-storage.mjs
PGLITE_MODULE=/tmp/joyeria-pg-validation/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/photo-operations.mjs
```

Esta prueba simula tablas de Storage y Auth; comprueba las políticas SQL, pero no ejecuta el servicio Storage ni valida carga, MIME o descarga de archivos.
