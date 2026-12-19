# Modelo inicial de datos

La migración propone el esquema inicial; **todavía no ha sido aplicada a una instancia ni habilita la tienda completa**. El acceso del cliente es solo de lectura: catálogo publicado para visitantes y datos privados solamente para usuarios autenticados inscritos como administradores mediante una operación de confianza. No se concede escritura a `anon` ni `authenticated`. La membresía administrativa está en un esquema privado y solo debe gestionarla un operador autorizado mediante un procedimiento seguro. Deshabilitar el registro público no reemplaza las políticas RLS.

Las fotos tienen posiciones 1–4, máximo cuatro por producto, y un producto publicado requiere al menos una. Un borrador puede no tener fotos. Las migraciones proponen un bucket y operaciones autorizadas para registrar, ordenar y desvincular referencias; aún no se han aplicado ni probado en Storage real. Antes de subir imágenes hay que completar la validación de contenido, el procedimiento seguro de limpieza y los respaldos de objetos. Consulta `STORAGE.md`.

El pedido guardado es una **solicitud** y no demuestra que se haya enviado WhatsApp. Las líneas guardan una fotografía del nombre, variante y precio; una venta enlazada no puede duplicarse mediante el mismo `order_request_id`. Los montos son enteros en la unidad menor de la moneda. Los estados de pago deben derivarse de pagos registrados frente al total de venta; la anulación y los reembolsos requieren reglas explícitas.

## Trabajo obligatorio antes de conectar la aplicación

- Implementar un punto de entrada controlado y limitado para solicitudes públicas: validar datos, cantidades, variantes, moneda, precios y disponibilidad en el servidor, limitar abuso e incorporar idempotencia. No confiar en los precios enviados desde el navegador ni exponer información de otros clientes.
- Crear funciones/servicios de administración autenticados que realicen ventas y movimientos en transacciones atómicas, con control de concurrencia, existencia, idempotencia y auditoría. Una solicitud no reserva ni descuenta inventario. Registrar una venta debe descontar exactamente una vez; anularla o devolverla requiere una operación explícita y auditable.
- Definir flujo de pagos/anticipos, documentos comerciales y requisitos fiscales con el negocio. Evitar sobrescribir datos históricos de ventas o precios.
- Configurar Storage y reglas por objeto; validar número, tipo, tamaño, ruta y autorización de archivos. El límite de imágenes en la base no reemplaza la gestión de archivos huérfanos.
- Agregar políticas de escritura cuidadosamente revisadas o exponer operaciones específicas verificadas en el servidor. No utilizar la clave privilegiada en el navegador. Establecer copias externas de base y archivos y probar restauraciones.
- Ejecutar pruebas de migración y autorización contra la versión exacta de Supabase desplegada: usuarios anónimos, administradores, usuarios autenticados sin privilegios, carreras concurrentes y reversión de transacciones. La prueba aislada descrita abajo no sustituye estas pruebas.

## Comprobación aislada del esquema

`tests/isolated-schema.mjs` ejecuta la migración en una base temporal PGlite con una simulación mínima de Auth y los roles `anon` y `authenticated`. Comprueba la visibilidad de borradores y pedidos, denegación de escrituras, inventario negativo y límites de fotos. No utiliza datos reales ni conecta con Supabase. Por ejemplo, desde la raíz del proyecto:

```sh
npm install --prefix /tmp/joyeria-pg-validation --no-save @electric-sql/pglite@0.6.3
PGLITE_MODULE=/tmp/joyeria-pg-validation/node_modules/@electric-sql/pglite/dist/index.js node supabase/tests/isolated-schema.mjs
```

Esta prueba **no cubre** Storage, JWT real, API de Supabase, múltiples conexiones concurrentes ni funciones de escritura, que aún faltan. No debe usarse para certificar el despliegue de producción.
