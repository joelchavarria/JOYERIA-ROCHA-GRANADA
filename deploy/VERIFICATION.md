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

## Navegación, detalles y carrito

El commit `5da424b` se desplegó correctamente en Coolify. La navegación muestra Inicio y Catálogo con el carrito accesible aparte, el logo circular y una cabecera del catálogo más baja. El pie compacto tiene iconos de redes y toma la dirección del panel mediante `public_store_address()`. La migración `202612190013_public_store_address.sql` quedó aplicada y registrada; se comprobó como `anon` que devuelve únicamente la dirección, mientras `store_settings` conserva RLS y no admite lectura anónima directa.

Cada producto tiene una tarjeta y abre un diálogo con fotografías, descripción y sus variantes activas. Para piezas con precio, los controles de color/talla y cantidad usan la variante real, respetan stock, acumulados en carrito, máximo 999 unidades y 50 variantes. El carrito persiste solo identificadores y cantidades, reconstruyendo precio, fotos y disponibilidad desde el catálogo actual. Una carga fallida no borra la selección guardada. Las piezas por consulta continúan sin compra habilitada ni datos de venta inventados.

Compilación, lint y 22 pruebas de dominio/pedidos aprobadas. Pruebas de navegador con Supabase y pedidos simulados verificaron agrupación, combinaciones de variantes, acumulados de 3 y 2 unidades, restauración tras recarga, actualización de precio y stock, fallo del catálogo, diálogo en 320/390 px, cierre con Escape y retorno de foco. Un pedido interceptado contenía las variantes y cantidades elegidas (1 y 2); el enlace a WhatsApp apareció solo después de la respuesta simulada de persistencia. No se crearon pedidos ni variantes reales, y no se enviaron solicitudes a WhatsApp.

La revisión final del dominio público confirmó los dos productos reales y sus fotos, los diálogos por consulta, navegación y carrito, cabecera de catálogo de menos de 210 px, pie con la dirección guardada e iconos, y acceso al panel cargado correctamente. Se comprobaron 1440, 390 y 320 px sin desbordamientos; ningún error JavaScript ni solicitud de WhatsApp. El servidor devolvió salud `ok`.

## Precios, inventario y administración compartida

Los dos productos reales se configuraron desde el panel con los datos autorizados por la tienda. Ambos conservan su foto, estado publicado y una variante activa Dorado, sin talla registrada:

| Producto | Precio NIO | Existencias finales |
| --- | ---: | ---: |
| Aretes de corazón · tono dorado | C$200 | 6 |
| Collar de corazón abierto · tono dorado | C$220 | 6 |

Cada carga inicial quedó registrada como un movimiento de +6 con su motivo. Una consulta posterior confirmó los precios, las seis unidades y ambos movimientos originales. Los accesos temporales se revocaron; el operador de la carga inicial conserva únicamente su registro desactivado para mantener la trazabilidad de esas operaciones, sin permisos administrativos ni sesiones.

El panel comparte el logo oficial circular, rojo vino `#6E0B14`, perla y champagne con la tienda. Se reforzaron bordes, estados de foco, tarjetas, controles de al menos 44 px y campos móviles de 16 px. Los estados de carga usan la misma paleta y anuncian su progreso. Compilación y lint aprobados; los seis módulos autenticados se revisaron a 1440, 390 y 320 px sin desbordamiento de página ni errores JavaScript. El borde de los campos de acceso alcanzó contraste 3,69:1 contra blanco.

La prueba real sobre `08f49fa` agregó desde los diálogos una unidad de cada producto y guardó un pedido de C$420, con cliente y dirección de prueba, visible en el panel. Repetir la misma solicitud devolvió la misma referencia. Crear y confirmar el pedido mantuvo seis unidades de cada variante. Confirmar su venta registró exactamente una venta y dos movimientos de -1, dejando cinco unidades de cada pieza. Dos reintentos simultáneos con la misma clave devolvieron esa misma venta; otra clave no creó una venta ni movimientos adicionales. El pedido pudo finalizarse.

La limpieza transaccional eliminó exclusivamente el pedido, venta, movimientos y referencias de esa prueba. Revirtió solo su descuento contra las existencias actuales, restaurando seis unidades por variante; comprobó que los dos movimientos iniciales permanecieran idénticos. No se eliminaron productos, variantes, fotografías ni historial ajeno. El operador de la prueba fue eliminado. No se enviaron solicitudes ni mensajes a WhatsApp.

El catálogo, los dos diálogos y el carrito se verificaron además a 390 y 320 px: fotografías y descripción visibles, selección Dorado, cantidades y total C$420, sin desbordamientos ni errores. Esta revisión móvil no envió el formulario ni modificó datos comerciales.

El ajuste final `90d941e` se desplegó en Coolify mediante `eytqnwdljlvvaiz3jjwnitxg`; terminó en `finished` y la aplicación reportó `running:healthy`. Evita cortes dentro del botón Actualizar, encabezados y estados del inventario; la tabla tiene desplazamiento interno, una indicación móvil y una región accesible por teclado. Este último cambio afecta únicamente su presentación y accesibilidad.

La comprobación final en producción a 320 y 390 px confirmó la indicación visible, el foco de la región y su desplazamiento interno, sin cortes, desbordamientos ni errores. Se eliminó el operador temporal y no se repitieron pedidos ni ventas. Salud HTTP final: `ok`.

Capturas y resultados locales: `outputs/verification/admin-unified-results.json`, `real-order-sale-results.txt`, `real-order-admin.png`, `live-final-carrito-390.png` y `live-final-collar-details-320.png`.

## Comprobantes PDF, componentes y animaciones

El cambio `97a6eea` integra Tailwind CSS 4, componentes shadcn/ui (Dialog, Button, Badge, Alert y Separator) y Motion. La tienda y la administración se cargan por separado, las funciones de animación se importan de forma asíncrona con `LazyMotion` y el motor PDF se descarga únicamente al solicitar un documento. La compilación con configuración de Supabase habilitada pasó sin advertencias de tamaño de chunks. La adopción de Tailwind no incluye un reset global de los formularios existentes.

Ventas se separó en adaptador Supabase, contratos y transformación de dominio, hook y componentes. El cliente autenticado se comparte desde `src/lib/supabase`; las reglas monetarias comunes están en `src/domain`. El comprobante recarga la cabecera por ID, usa precios históricos y rechaza lecturas incompletas de líneas o pagos. El estado de pago se calcula solo con registros `recorded`; finalizar o anular una venta no se interpreta como cobro ni devolución.

Compilación, lint y 57 pruebas automáticas pasaron. La revisión React Doctor detectó imports completos de Motion y la salida del último elemento del carrito; ambos se corrigieron. Sus avisos restantes sobre exportaciones de variantes de shadcn, complejidad de vistas y roles explícitos de la tabla se revisaron: los roles conservan la semántica al adaptar visualmente las celdas a una cuadrícula móvil. No se desactivaron reglas para ocultarlos.

Las pruebas de navegador locales usaron respuestas sintéticas aisladas. Se descargaron PDF reales a 1440, 390 y 320 px y desde un contexto Chrome Pixel 7 con entrada táctil y `isMobile`. Se verificaron logo incrustado, color vino, nombre/dirección, cliente, productos y total C$420. Un documento con 40 descripciones largas generó cinco páginas y conservó todos los textos y su total. Se inspeccionaron las páginas inicial y final. También se verificaron pago completo, parcial, pagos anulados y venta anulada como estados independientes. Un fallo simulado al preparar el logo mostró un error y permitió descargar correctamente al reintentar.

El diálogo mantiene Tab/Shift+Tab dentro de sus controles y devuelve el foco al botón de la venta al cerrar con Escape o Volver. La prueba detectó y permitió corregir la pérdida de foco durante la carga. No hubo desbordamientos horizontales ni errores JavaScript en los casos revisados. La prueba con emulación de móvil no constituye una comprobación en un teléfono físico ni en Safari iOS.

Las animaciones de secciones, tarjetas y carrito se revisaron a 320/390 px, tanto normales como con movimiento reducido. Se verificó quitar la última fila sin perder su transición. El pie muestra Granada, Nicaragua debajo del nombre, copyright con año actual y redes; omite la dirección duplicada cuando coincide con la ciudad, conservando una dirección específica si se configura. Se revisó a 320/390/1440 px. Todas estas pruebas locales bloquearon WhatsApp y no modificaron datos de producción.

Coolify publicó `97a6eea` mediante el despliegue `ljc4fo2ouue1ywdy5t9f4kyh`, finalizado con aplicación `running:healthy`. La revisión anónima del dominio a 1440/390/320 px confirmó portada, catálogo con los dos productos reales y footer actualizado, sin desbordamiento, errores JavaScript, escrituras comerciales ni solicitudes a WhatsApp.

La prueba de producción creó un único pedido controlado de C$420 y su venta desde el panel. El pedido conservó las existencias hasta confirmar la venta; esta descontó una unidad de cada variante. Desde Ventas → Ver comprobante → Descargar PDF se obtuvieron cuatro archivos reales: escritorio, 390 px, 320 px y una segunda sesión Chrome Pixel 7 emulada, reutilizando la misma venta. Los cuatro archivos midieron 60.959 bytes, con una página y el logo incrustado. Se extrajeron y comprobaron nombre y dirección actuales de `store_settings`, cliente de prueba, ambos productos, precios C$200/C$220, total C$420, paleta vino y estado de pago «No registrado». Se inspeccionó el PDF renderizado.

La limpieza transaccional retiró exclusivamente pedido, venta, movimientos y referencias de la prueba, revirtió solo su descuento y eliminó el operador temporal. Una consulta independiente confirmó precios NIO 20.000/22.000 en unidades menores, seis unidades por variante, dos movimientos iniciales intactos, cero pedidos/ventas de esa prueba y cero administradores temporales activos. Los productos y sus fotos permanecieron publicados. Salud final HTTP: `ok`. No se enviaron mensajes ni solicitudes a WhatsApp.

Evidencias locales: `outputs/verification/receipt-real-results.txt`, `receipt-real-pixel7.pdf`, `receipt-real-preview-pixel7-total.png`, `receipt-final-database.json`, `shared-ui-live-results.json` y `footer-live-final-320.png`.

## Registro de pagos en efectivo y transferencia

Coolify desplegó `f49beb3` con ejecución `79mkgiywyzmgphnjvz3qco7q`, finalizada y aplicación `running:healthy`. La migración `202612190014_sale_payments.sql` se aplicó manualmente con respaldo previo y verificación de todos los hashes anteriores. Su RPC exige administración autorizada, serializa pagos por venta, rechaza importes superiores al saldo y devuelve el mismo pago para una solicitud ya completada. No actualiza inventario, líneas ni estados de ventas.

Pasaron lint, compilación con Supabase habilitado y 71 pruebas unitarias/de servidor. Las pruebas PostgreSQL en una base temporal comprobaron permisos, RLS, reintentos concurrentes, conflictos de claves, montos inválidos, rechazos sin registros parciales e inventario exactamente igual antes/después de los pagos. La base temporal se eliminó.

El panel conserva el intento por usuario antes de enviar la petición. La prueba local Chrome Pixel 7 simuló pérdida de respuesta después de registrar cada pago: efectivo C$200 y transferencia C$220. Tras desconexión y recarga, el reintento reutilizó la misma clave y contenido; también funcionó con saldo cero después del pago final. Cuatro solicitudes produjeron solo dos pagos. Los PDF descargados mostraron Pendiente/saldo C$220 y Pagado/saldo C$0.

La prueba en producción creó un único pedido controlado de C$420 y lo convirtió en venta. El pedido mantuvo seis unidades de cada producto; confirmar la venta dejó cinco y exactamente dos movimientos de -1. Desde el panel móvil se registraron efectivo C$200 y transferencia C$220, sin mover inventario de nuevo. Los dos PDF descargados incluyeron nombre, dirección, logo, artículos y saldos correctos. Repetir ambos pagos después de llegar a saldo cero devolvió sus IDs originales. Un pago adicional de C$1 fue rechazado. Se revisó además la presentación a 320 px.

La limpieza retiró únicamente pedido, venta, dos pagos, movimientos y referencias identificados de la prueba, restauró su descuento y eliminó el operador temporal. La consulta independiente confirmó seis unidades por variante, dos movimientos iniciales conservados, cero pagos y cero pedidos controlados restantes. No se enviaron mensajes ni solicitudes a WhatsApp.

Evidencias locales: `outputs/verification/payment-real-results.txt`, `payment-real-pending.pdf`, `payment-real-paid.pdf` y `payment-local-results.txt`. La revisión móvil se realizó en Chrome con emulación táctil, no en un teléfono físico.
