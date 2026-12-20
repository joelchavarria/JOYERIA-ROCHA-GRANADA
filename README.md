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

Sin URLs configuradas el catálogo queda vacío y se usa contenido de respaldo para la portada y el contacto. Los datos bancarios de ejemplo no se muestran; verifica el contenido y los datos de contacto antes de publicar. La tienda desplegada utiliza Supabase para el catálogo y la administración.

## Organización del frontend

El código separa el acceso a datos (`src/api`), los hooks (`src/hooks`), las reglas y tipos de dominio (`src/domain`), los componentes reutilizables (`src/components`) y las páginas (`src/pages`). La tienda admite fuentes CSV y Supabase; el despliegue de Joyería Rocha utiliza Supabase. El servidor integrado de pedidos está en `deploy/`.

## Tienda y administración

La ruta `/seleccion` permite reunir productos y registrar un pedido con nombre, teléfono y dirección opcional. `POST /api/orders` valida los datos y guarda la solicitud antes de devolver la referencia y habilitar el enlace de WhatsApp. Los reintentos conservan el mismo UUID y datos. La solicitud no reserva ni descuenta inventario y el sistema no envía mensajes automáticamente.

El panel `/gestion-rocha` utiliza Supabase Auth y permisos administrativos en la base. Incluye Resumen, Productos, Inventario, Pedidos, Ventas y Ajustes. Confirmar una venta desde un pedido descuenta existencias en una transacción; los reintentos del mismo pedido no generan una segunda venta. El número de WhatsApp se configura en Ajustes. Sin número, el pedido puede guardarse, pero no se muestra un enlace de WhatsApp.

Las fotos de producto se comprimen antes de subirlas al bucket privado `product-photos`: máximo cuatro y al menos una para publicar. Cada variante tiene precio y existencias propios. El comprobante comercial no sustituye una factura fiscal.

Consulta [deploy/README.md](deploy/README.md) para variables, límites persistentes y operación; [supabase/README.md](supabase/README.md) para tablas y migraciones. La clave privilegiada solo existe en el servidor; las variables `VITE_` son públicas. La ruta del panel no es una medida de seguridad.

Siguen pendientes los flujos completos de pagos, devoluciones y documentos fiscales, respaldos externos con restauración probada, y limpieza segura de archivos huérfanos. Las operaciones de administración requieren conexión; las pruebas en navegador no sustituyen validación de instalación PWA en los dispositivos de la dueña.
