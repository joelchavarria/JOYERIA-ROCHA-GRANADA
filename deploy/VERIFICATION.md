# Verificación del flujo desplegado

Pruebas realizadas en la instancia de Joyería Rocha, con productos, cliente y administrador temporales. Los datos y objetos de prueba se eliminaron al finalizar; se comprobó que no quedaran productos ni cuentas temporales.

## Navegador y servicios reales

- Catálogo → selección → formulario → pedido guardado en PostgreSQL y visible en Pedidos del panel con nombre, teléfono y dirección.
- El enlace de WhatsApp apareció después de la respuesta de persistencia y contenía la referencia guardada. Para verificarlo se simuló un número ficticio únicamente en el contexto aislado del navegador: no se configuró el contacto real de la tienda.
- Repetir el POST con el mismo UUID devolvió la misma referencia y conservó un solo pedido. Cambiar los datos con ese UUID fue rechazado; un origen no permitido también fue rechazado.
- Crear y confirmar el pedido no descontó stock. Confirmar la venta desde el panel pasó de 10 a 9 unidades: una venta, una línea y un movimiento de -1.
- Dos reintentos HTTP simultáneos de esa confirmación devolvieron la misma venta. Otra clave de operación para el mismo pedido no creó otra venta. El inventario permaneció en 9.
- El pedido pudo finalizarse después de registrar su venta.
- Crear producto con una foto JPEG desde el formulario guardó un borrador, una referencia y un objeto WebP de 63.186 bytes en Storage. El flujo mantiene el borrador hasta agregar variantes y publicar.
- Panel revisado en escritorio y móvil de 390 px, sin desbordamiento horizontal.
- Cero solicitudes a dominios de WhatsApp; ningún enlace de mensajería se abrió y ningún mensaje se envió.

La configuración del número oficial se deja a la dueña en Ajustes. Sin número, los pedidos se guardan y muestran su referencia, pero no se habilita WhatsApp.

## Otras comprobaciones

Compilación y lint aprobados; 31 pruebas de servidor, formulario y fotos aprobadas. Las pruebas de navegador aisladas verificaron mínimo 1 y máximo 4 fotos, vistas previas, compresión, fallo parcial, reintento de las mismas rutas y recuperación de una imagen dañada.

`supabase/tests/order-concurrency.py` verificó concurrencia en una base PostgreSQL temporal del servidor: solicitudes duplicadas, confirmaciones con la misma o distinta clave, y pedidos que compiten por existencias insuficientes. La base temporal se eliminó. Un ensayo separado de cuatro procesos con SQLite y 120 intentos respetó exactamente el límite de 15.

La clave privilegiada fue comprobada como variable exclusiva del runtime y ausente de los archivos JavaScript públicos. Estos resultados cubren los casos descritos; no constituyen una auditoría integral de seguridad ni validan pagos, devoluciones, facturación fiscal o restauración de respaldos.

Las imágenes públicas de portada se convirtieron a WebP conservando los JPEG originales: 9.161.838 bytes de origen frente a 355.448 bytes para las cuatro versiones web. La optimización posterior solo cambia imágenes y sus referencias; no modifica el flujo de pedidos probado.
