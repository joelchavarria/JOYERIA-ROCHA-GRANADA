# Fotos de productos: diseño inicial

La migración `202612190005_product_photo_storage.sql` crea/configura el bucket **privado** `product-photos`. Una foto se identifica por una ruta con UUID en minúsculas y extensión admitida:

`products/<uuid-producto>/<uuid-foto>.jpg|jpeg|png|webp`

`product_photos.storage_path` contiene exactamente esa ruta y el UUID de la ruta debe coincidir con `product_id`. El bucket limita cada archivo a 8 MiB y acepta MIME `image/jpeg`, `image/png` e `image/webp`. La base mantiene las posiciones del 1 al 4 y exige al menos una referencia antes de publicar.

La lectura anónima de `storage.objects` se permite solo cuando el archivo está registrado y el producto publicado. El bucket no es público: un cliente puede pedir la descarga autenticada usando la clave publicable y las políticas RLS. Las cuentas administradoras inscritas en `private.store_admins` pueden leer y subir objetos con nombres válidos para productos existentes. La política no permite sobrescrituras; el borrado se permite únicamente si ninguna foto referencia al objeto. No hay permisos de Storage otorgados en esta migración: Supabase debe conservar sus grants y RLS normales.

Para reemplazar una foto, se sube un archivo con un UUID nuevo, se cambian las referencias mediante una transacción autorizada y se elimina el archivo anterior únicamente después de dejar de referenciarlo. Si falla el registro de la foto, se debe limpiar el archivo temporal. El almacenamiento y la base no participan en una misma transacción, por lo que se necesita limpieza periódica de huérfanos y reconciliación de archivos faltantes.

## Pendiente antes de utilizar con clientes reales

- Las políticas y la validación del bucket **no garantizan** que la imagen declarada sea una imagen válida, ni limitan a cuatro los archivos físicos subidos sin registrar. Un servicio de confianza debe inspeccionar/decodificar la imagen, aplicar límites de tamaño y dimensiones, controlar abuso y coordinar subida, alta y limpieza. La restricción de cuatro se aplica a las referencias, no a objetos huérfanos.
- La base comprueba el formato de la ruta, pero no que el objeto exista. La publicación debe comprobar existencia real y manejar fallos de Storage; una referencia sola no demuestra que la imagen se pueda descargar.
- Una URL firmada emitida mientras un producto está publicado puede seguir funcionando hasta que expire aunque se despublique el producto. Si la retirada inmediata es requisito, debe servir las imágenes un proxy controlado que valide el estado en cada solicitud, sin URLs firmadas persistentes.
- Probar migraciones y políticas en la versión exacta de Supabase desplegada, incluidas descargas reales anónimas/autenticadas, denegación de otros buckets y borradores, límites de MIME/tamaño y condiciones de carrera. Configurar respaldos independientes de los objetos y de la base.
- No se han habilitado operaciones administrativas de escritura para `product_photos` en la API. Hacen falta funciones o servicio seguros con autorización, y la asignación segura de administradores.

## Prueba aislada

Después de instalar PGlite como se indica en `README.md`, ejecutar:

```sh
PGLITE_MODULE=/tmp/joyeria-pg-validation/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/isolated-storage.mjs
```

Esta prueba simula tablas de Storage y Auth; comprueba las políticas SQL, pero no ejecuta el servicio Storage ni valida carga, MIME o descarga de archivos.
