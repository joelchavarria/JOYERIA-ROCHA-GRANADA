# Joyería Rocha

Tienda y administración para Joyería Rocha, Granada, Nicaragua. React 19 + TypeScript + Vite, Supabase Auth/PostgreSQL/Storage y un servicio Node para registrar pedidos. El despliegue usa Coolify.

## Desarrollo

```bash
npm ci
npm run dev
npm run check
```

Configura las variables públicas de `.env.example` en un archivo local excluido de Git. `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` conectan la interfaz con Supabase. Las variables `VITE_` se incorporan al JavaScript público: nunca deben contener una clave privilegiada. El servicio de pedidos recibe sus secretos únicamente en el runtime del servidor.

## Funciones

- `/`: presentación del negocio y servicios.
- `/catalogo`: productos publicados, filtros, detalle, fotos, variantes y carrito.
- `/seleccion`: carrito y formulario; el pedido se guarda antes de habilitar WhatsApp. La aplicación no envía mensajes automáticamente.
- `/gestion-rocha`: autenticación, productos, fotos, inventario, pedidos, ventas y ajustes.

Cada variante conserva su precio e inventario. Crear un pedido no reserva ni descuenta unidades. Confirmar la venta descuenta existencias en una transacción; los reintentos no generan una segunda venta. Las fotos se comprimen antes de subirlas al bucket privado `product-photos`; se necesita entre una y cuatro para publicar.

Ventas permite abrir un comprobante con el logo, los datos guardados del negocio, cliente, precios históricos y total. El PDF se genera en el dispositivo y puede descargarse directamente; no se almacena en un enlace público ni se envía por mensajería. El estado de pago procede exclusivamente de los pagos registrados. Es un comprobante comercial, no una factura fiscal.

Desde Ventas también se pueden registrar pagos recibidos en **efectivo** o por **transferencia**, parciales o por el saldo completo. La transferencia admite una referencia opcional. El panel muestra total, monto pagado, saldo e historial; la vista y el PDF indican **Pendiente** mientras exista saldo y **Pagado** cuando queda en cero. Registrar un pago es una operación separada: no crea otra venta ni vuelve a descontar inventario. La aplicación registra el dinero recibido por la tienda; no inicia transferencias bancarias.

Antes de enviar un pago, el navegador conserva su UUID y contenido bajo la cuenta que lo inició. Si se pierde la respuesta, se reintenta esa misma operación; no se debe crear otro intento, borrar el almacenamiento ni descartar su referencia para resolver la incertidumbre. Consulta la recuperación en [ARCHITECTURE.md](ARCHITECTURE.md#recuperación-de-un-pago-sin-confirmación).

Desde **Ajustes**, el nombre del negocio, el logo de la cabecera y la imagen de portada se pueden modificar. Las imágenes se previsualizan y comprimen antes de guardarlas. El nombre y el logo se comparten con la tienda, el panel y los comprobantes; el icono de la pestaña también usa el logo. Los iconos de una PWA ya instalada pueden conservar su caché del sistema.

## Interfaz y arquitectura

Tailwind CSS 4 y shadcn/ui proporcionan los nuevos controles compartidos y el diálogo del comprobante, con la paleta vino/perla de la tienda. Motion aporta transiciones que respetan la preferencia de movimiento reducido. La adopción es gradual: los módulos anteriores mantienen sus estilos existentes.

Ventas separa repositorio de datos, reglas de negocio, hooks y componentes. Los comprobantes separan validación, vista previa y exportación PDF. Consulta [ARCHITECTURE.md](ARCHITECTURE.md), [componentes UI](src/components/ui/README.md) y [comprobantes](src/receipts/README.md).

## Producción y verificaciones

El `Dockerfile` compila con Node y sirve la aplicación y `POST /api/orders` con un proceso Node sin privilegios en el puerto 80. `/api/health` informa su estado. Coolify debe disponer de las variables públicas durante la compilación y de los secretos del servidor durante la ejecución.

- [Operación y despliegue](deploy/README.md)
- [Tablas, relaciones y migraciones](supabase/README.md)
- [Resultados de las pruebas](deploy/VERIFICATION.md)
- `npm run test:receipts`: importes, pagos, validación y generación/paginación PDF.
- `npm test`: comprobantes, catálogo, carrito, fotos y flujo de pedidos/servidor.
- `supabase/tests/payment-operations.py`: pagos, autorización, concurrencia y ausencia de cambios de inventario en PostgreSQL aislado; consulta las condiciones de ejecución en [Supabase](supabase/README.md#pruebas-de-pagos).

Supabase es la fuente de producción. Los adaptadores CSV heredados permanecen en `src/api` para compatibilidad; no sustituyen la base de inventario ni las transacciones. La configuración real del contacto y la dirección se administra en Ajustes.

Faltan reembolsos, anulación de pagos desde el panel, documentos fiscales y respaldos externos con pruebas de restauración. Las operaciones comerciales necesitan conexión. Las pruebas con tamaños móviles no sustituyen la comprobación en los teléfonos de la tienda.
