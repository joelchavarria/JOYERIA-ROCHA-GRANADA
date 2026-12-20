# Arquitectura de Joyería Rocha

## Decisiones actuales

React + TypeScript + Vite sigue siendo la base. Tailwind CSS 4, shadcn/ui y Motion se integran en esa aplicación; no requieren una migración a Next.js. Next.js se evaluaría para un proyecto de renderizado de páginas públicas en servidor, metadatos de productos y posicionamiento. Cambiar únicamente el empaquetador no aporta esas funciones por sí solo: sería necesario diseñar también las rutas, lecturas en servidor, caché y despliegue.

Referencias: [shadcn/ui con Vite](https://ui.shadcn.com/docs/installation/vite), [migración de Vite a Next.js](https://nextjs.org/docs/app/guides/migrating/from-vite), [accesibilidad de Motion](https://motion.dev/docs/react-accessibility).

## Capas y dependencias

```mermaid
flowchart LR
  UI[Componentes React] --> Hooks[Hooks de aplicación]
  Hooks --> Contract[Contrato SalesRepository]
  Adapter[Adaptador Supabase] -. implementa .-> Contract
  Adapter --> DB[Auth y PostgreSQL con RLS]
  Adapter --> Domain[Dominio: validación e importes]
  UI --> Preview[Vista del comprobante]
  UI --> Download[Hook de descarga]
  Download --> Export[Generación local PDF]
  Export --> Domain
```

| Carpeta | Responsabilidad |
| --- | --- |
| `src/pages`, `src/components` | Pantallas y piezas de la tienda pública |
| `src/api`, `src/hooks`, `src/domain` | Adaptadores públicos, estado del catálogo/carrito y reglas compartidas |
| `src/features/sales/api` | Lecturas autorizadas de Supabase; recarga de la venta y comprobación de resultados completos |
| `src/features/sales/domain` | Contratos y transformación de precios históricos y pagos al documento |
| `src/features/sales/hooks` | Carga, cancelación de peticiones y estados de la interfaz |
| `src/features/sales/components` | Historial de ventas y composición de controles/comprobante |
| `src/receipts` | Modelo, validación y presentación del comprobante |
| `src/receipts/hooks`, `src/receipts/pdf` | Descarga, generación paginada e incorporación del logo oficial |
| `src/components/ui` | Componentes shadcn/ui compartidos; sin llamadas a Supabase |
| `src/components/motion` | Comportamiento de animaciones reutilizable |
| `src/lib/supabase` | Cliente autenticado único, sin claves privilegiadas |
| `src/admin` | Composición del panel y módulos administrativos existentes |
| `deploy`, `supabase` | API de pedidos, despliegue, esquema, políticas y transacciones |

La extracción se realizó en Ventas y Comprobantes; los demás módulos administrativos pueden adoptar el mismo patrón gradualmente. No hay capas vacías ni un repositorio genérico que oculte las operaciones comerciales.

## Invariantes comerciales y de privacidad

- Los importes son enteros en unidades menores. El dominio valida límites, cantidades y total antes de presentar o exportar.
- Un comprobante utiliza `sale_lines`, no el precio actual del catálogo. Recarga la cabecera por ID y toma nombre/dirección/contacto de los ajustes actuales.
- Solo los pagos con estado `recorded` cuentan. Venta finalizada y pago recibido son estados independientes; una venta anulada no implica un reembolso.
- Si la API no entrega todas las líneas o pagos, no se genera un comprobante parcial.
- RLS y las transacciones siguen en PostgreSQL. Ocultar una ruta o un botón no concede ni reemplaza permisos.
- El PDF se crea en memoria al solicitarlo. El motor se carga por separado; no hay envío del documento a servicios externos ni almacenamiento público de datos del cliente.
- React escapa los textos de la vista. El generador usa texto y tablas PDF, sin interpretar HTML de productos o clientes.

## Interfaz y evolución

El tema vino/perla se comparte entre tienda, panel, controles y PDF. Tailwind se incorpora sin un reset global que cambie los formularios existentes. Las animaciones son breves y respetan movimiento reducido. Los controles nuevos deben conservar foco visible, tamaño táctil y lectura a 320 px.

Para agregar un caso de uso de ventas: definir primero el contrato y las reglas puras, implementarlo en el adaptador, conectarlo mediante el hook y presentar sus estados con componentes. Las pruebas deben verificar importes, permisos, reintentos y resultados del usuario, evitando repetir la implementación en el test.
