# Joyería Rocha Web

Frontend React para catálogo de Joyería Rocha con contenido editable desde Google Sheets y assets reemplazables desde Google Drive.

Google Sheet base: https://docs.google.com/spreadsheets/d/1xl1Ut8WH77GG4Bc1E3UAjrvfV6q8HMNmEbRRRX8t-q4

## Contenido editable

La app está preparada para leer CSV públicos por pestaña:

- `productos`: catálogo, precios, stock, material, foto y destacado.
- `categorías`: filtros del catálogo.
- `home`: textos, WhatsApp, ubicación, Instagram y hero.
- `tema`: colores principales.
- `links_sociales`: enlaces visibles en el footer.
- `datos_bancarios`: opciones de pago.

Copia `.env.example` a `.env` y pega las URLs CSV publicadas desde Google Sheets.

```bash
npm install
npm run dev
```

Google Sheets es la fuente temporal disponible; la integración con Supabase todavía está pendiente. La aplicación presenta el catálogo, aplica filtros y prepara consultas para WhatsApp.

Mientras la Sheet no esté publicada como CSV, Google devuelve una página de login y el navegador no puede leer esos datos. En ese caso la web usa `src/data/fallbackData.ts` solo como respaldo técnico para desarrollo local, no como catálogo final.

## Rutas

- `/`: home profesional con hero, piezas destacadas, servicios y pagos.
- `/catalogo`: catálogo completo con búsqueda, filtros por categoría/material/disponibilidad/precio y ordenamiento.

## Imágenes

Las imágenes también se controlan desde la Sheet usando la columna `imageUrl`. Para que se vean en la web, cada URL debe ser pública para un navegador anónimo o debe apuntar a un archivo servido por la app, por ejemplo `/products/joyeria-rocha-001.jpg`.

Cuando tengas el Drive listo, coloca en la Sheet los enlaces públicos de:

- logo
- hero
- fotos de productos
- banners

## Producción

```bash
npm run build
```

### Despliegue en Coolify

El repositorio incluye un `Dockerfile` multietapa: compila con Node y sirve el resultado mediante Nginx en el puerto **80**. El servidor devuelve la aplicación para rutas como `/catalogo` y `/seleccion` al abrirlas directamente o recargarlas. En Coolify, crea una aplicación desde este repositorio, selecciona el método de compilación Dockerfile y configura el puerto de la aplicación como `80`. Configura el dominio y HTTPS cuando estén disponibles.

Si se utiliza Google Sheets, configura las variables `VITE_*` de `.env.example` como **variables de compilación** en Coolify y vuelve a desplegar después de cambiarlas: Vite las incorpora durante el build, no al iniciar el contenedor. Son valores públicos visibles en el navegador; nunca pongas contraseñas ni claves privadas en ellas. El archivo `.env` local está excluido del contexto de Docker.

Sin URLs configuradas el catálogo queda vacío y se usa contenido de respaldo para la portada y el contacto. Los datos bancarios de ejemplo no se muestran; verifica el contenido y los datos de contacto antes de publicar. El panel real y la conexión a Supabase todavía están pendientes.

## Organización del frontend

El código separa el acceso a datos (`src/api`), los hooks (`src/hooks`), las reglas y tipos de dominio (`src/domain`), los componentes reutilizables (`src/components`) y las páginas (`src/pages`). La fuente actual lee CSV; los contratos de comercio describen la integración futura sin implementar seguridad ni persistencia por sí mismos.

## Avance hacia la tienda

La ruta `/seleccion` permite reunir productos y cantidades durante la navegación, con un total estimado. La selección es temporal: se pierde al recargar, no reserva ni descuenta inventario y no crea pedidos. El formulario de pedido permanece pendiente hasta contar con persistencia segura; el botón existente de consulta por producto sigue abriendo WhatsApp y no acredita que se haya enviado el mensaje.

El panel `/gestion-rocha` utiliza Supabase Auth y necesita las variables públicas de `.env.example`, las migraciones aplicadas y una cuenta administradora autorizada. Incluye funciones iniciales de catálogo, movimientos de inventario y venta rápida, pero debe probarse contra la instancia real antes de usarlo. La ruta no es una medida de seguridad. Además, `/gestion-vista-previa` sigue disponible solo en desarrollo como vista de lectura.

Pendientes de integración: carga de 1 a 4 fotos, publicación de productos, pedidos registrados antes de abrir WhatsApp, pagos y comprobantes comerciales. La PWA de gestión necesita HTTPS y pruebas en dispositivos; sus operaciones requieren conexión. Las condiciones de pago, dirección de entrega y emisión fiscal requieren definición con la tienda.

### Contrato para la integración

`src/domain/commerce.ts` define tipos iniciales para variantes, fotos y solicitudes; no implementa una API ni sustituye reglas de acceso. La futura operación de crear solicitud debe validar los datos y recuperar precios y variantes desde la fuente autorizada, guardar la solicitud de forma persistente antes de abrir WhatsApp y evitar duplicados ante reintentos. El estado inicial indica únicamente que se creó la solicitud; no verifica el envío por WhatsApp. Registrar una venta y descontar existencia debe ser una operación autorizada, atómica e idempotente con su movimiento correspondiente.
