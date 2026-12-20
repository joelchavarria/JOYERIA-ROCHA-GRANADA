# Componentes compartidos de interfaz

Estos cinco componentes se incorporaron desde el registro oficial de shadcn/ui con su CLI 4.24.1 (estilo `new-york`, primitivas Radix): Button, Dialog, Badge, Separator y Alert. Su código permanece en el repositorio para adaptar la presentación sin acoplarlos a Supabase ni a reglas comerciales.

- `src/lib/utils.ts`: combinación de clases con `clsx` y `tailwind-merge`.
- `src/ui.css`: tema Tailwind 4 conectado a los colores de `src/brand.css`.
- `components.json`: configuración del registro y rutas para agregar componentes.
- `@/…`: alias de `src/`, compartido por TypeScript y Vite.

Se omite Preflight global para conservar los formularios y la tienda existentes. El ajuste base se limita a elementos `data-ui="rocha"`. Las utilidades se generan sin una capa CSS adicional para que prevalezcan sobre reglas genéricas antiguas como `button { color: inherit }`; los estilos específicos del módulo pueden seguir personalizándolas.

Adaptaciones locales: botones con área de al menos 44 px y tipo `button` por defecto, etiqueta de cierre en español, título de alerta sin truncamiento y respeto por movimiento reducido. Los diálogos usan el portal, manejo de foco y teclado de Radix. Los componentes de negocio deben conservar sus reglas y estados en sus propios hooks y dominio.

Fuentes: [instalación en Vite](https://ui.shadcn.com/docs/installation/vite), [desactivar Preflight](https://tailwindcss.com/docs/preflight#disabling-preflight), [Motion para React](https://motion.dev/docs/react-installation).
