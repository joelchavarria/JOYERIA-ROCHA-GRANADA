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

## Producto completo y paleta seleccionada

La tienda y el panel se desplegaron con el color principal elegido `#6E0B14`, fondos blancos/perla y acentos champagne. La compilación y lint pasaron.

Una prueba posterior creó desde el formulario del panel un producto temporal con cuatro JPEG. Se guardaron cuatro WebP reales de 63.186, 63.970, 70.582 y 84.204 bytes y posiciones 1–4. Desde el mismo panel se crearon las variantes Dorado / talla 7 (NIO 1.250) y Plateado / talla 8 (NIO 1.450), y se registraron entradas de inventario de cinco y tres unidades respectivamente.

El producto se publicó mediante el botón del panel. Un contexto anónimo de navegador verificó ambos precios, variantes y existencias y abrió las cuatro fotos de cada galería, todas decodificadas correctamente. El catálogo no tuvo desbordamiento horizontal a 390 ni 320 px; el panel también se revisó a 390 px. Se inspeccionaron las capturas de escritorio y móvil.

No se enviaron solicitudes a WhatsApp. El producto, sus variantes, movimientos de prueba, cuatro archivos y cuenta administradora temporal se eliminaron; una consulta posterior confirmó cero productos y cuentas con los identificadores de esta prueba. No se alteraron productos ni cuentas de la dueña.

## Catálogo real y nueva imagen de marca

El commit `dcf05ca923c7859d1038101ed30ba1040873265a` se desplegó en Coolify; el despliegue terminó y la aplicación reportó `running:healthy`.

Se crearon y conservaron dos productos solicitados por la tienda: «Aretes de corazón · tono dorado» y «Collar de corazón abierto · tono dorado», en las categorías Aretes y Collares. Cada uno tiene una fotografía real de la pieza en Storage, comprimida a WebP de 63.186 y 63.970 bytes respectivamente. Ambos quedaron publicados mediante el panel. No se inventaron precios, existencias ni materiales: se muestran como «Consultar precio» y «Consultar disponibilidad», sin botón para agregarlos a la selección. Al agregar variantes con precio e inventario podrán usarse en pedidos.

La portada usa el collage proporcionado, sin recortarlo, y únicamente las secciones Quiénes somos y Servicios. Se incorporó el texto aprobado sobre pulseras, cadenas y aretes en oro y otros materiales. El logo proporcionado aparece en la navegación, favicon e iconos PWA. Se mantiene `#6E0B14` con fondos perla.

Compilación, lint y 27 pruebas de dominio, pedidos y servidor aprobadas. Un navegador anónimo comprobó las dos fotografías, los textos de consulta, los filtros de disponibilidad y la ausencia de precios numéricos o botones de selección. La portada y el catálogo se verificaron a 1440, 390 y 320 px sin desbordamiento horizontal. La cuenta temporal usada para operar el panel se eliminó; los dos productos y sus fotos permanecen. Cero solicitudes a WhatsApp durante las comprobaciones.
