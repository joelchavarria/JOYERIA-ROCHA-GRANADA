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

Supabase es la fuente de producción. Los adaptadores CSV heredados permanecen en `src/api` para compatibilidad; no sustituyen la base de inventario ni las transacciones. La configuración real del contacto y la dirección se administra en Ajustes.

Los flujos completos de cobros, devoluciones, facturación fiscal y restauración de respaldos externos requieren trabajo independiente. Las operaciones comerciales necesitan conexión. Las pruebas con tamaños móviles no sustituyen la comprobación en los teléfonos de la tienda.
