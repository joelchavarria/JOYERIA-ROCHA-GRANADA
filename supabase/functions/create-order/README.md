# Handler de solicitudes y adaptador Edge

`handler.mjs` valida el pedido y llama al RPC `public.create_order_request` con credenciales de servidor. El runtime integrado de la web lo ejecuta después de aplicar sus límites persistentes; ver [deploy/README.md](../../../deploy/README.md) para variables y despliegue. No reserva inventario, no envía mensajes y no demuestra que el cliente haya enviado WhatsApp.

`index.ts` sigue siendo un adaptador alternativo para Supabase Edge Runtime (Deno), sin desplegar. Ese modo mantiene Turnstile y gateway obligatorios y no acepta el modo integrado desde cabeceras ni variables públicas. Los requisitos siguientes corresponden a ese adaptador Edge.

## Requisitos obligatorios de infraestructura

1. Interponer un gateway confiable que sea la **única vía de acceso** al endpoint y bloquee el acceso directo por red. El gateway debe eliminar siempre cualquier `X-Order-Gateway-Secret` entrante, insertar el valor privado configurado y limitar solicitudes antes de reenviarlas. La clave debe tener al menos 32 caracteres y generarse aleatoriamente. Debe protegerse en el gestor de secretos y mantenerse fuera del navegador y repositorio. El chequeo de cabecera no reemplaza el aislamiento de red ni TLS entre componentes cuando corresponda.
2. Aplicar límites efectivos por IP real verificada por el gateway, y también un límite global para ataques distribuidos; por ejemplo, empezar con 5 solicitudes por IP/minuto y 30/hora más un techo global, y ajustar según tráfico legítimo. No confiar en cabeceras de IP suministradas por el cliente: aceptar una IP reenviada solo desde proxies autenticados que eliminen los valores de entrada. El handler no usa IP ni confía en ninguna cabecera de IP. Se necesita además protección frente a inundaciones antes de la función; Turnstile no reemplaza el control de frecuencia.
3. Configurar Turnstile con el dominio real y acción `order_request`. El navegador envía el token al gateway y el handler lo valida con Siteverify, comprueba `success`, `hostname` y `action`. En reintentos se debe obtener un token nuevo: son de uso único. La integración requiere habilitar CSP y conectividad saliente HTTPS a Cloudflare.
4. Configurar CORS con una lista exacta de orígenes HTTPS, sin comodines. Solo se aceptan solicitudes con `Origin` permitido y `Content-Type: application/json`. El gateway debe reenviar las solicitudes OPTIONS y añadir también la cabecera privada al preflight.
5. Provisionar y probar la migración del RPC y los controles de acceso del proyecto. El RPC se concede exclusivamente a `service_role`; esa clave jamás debe figurar en JavaScript, variables `VITE_`, Git, URL, registros ni respuestas.
6. Desactivar el almacenamiento de cuerpos de petición, teléfonos, nombres, direcciones, tokens de Turnstile, cabeceras privadas y claves en los logs del proxy, runtime, proveedor y trazas. Definir retención de solicitudes y su información personal, alertas de fallos, copias y restauración.

## Variables privadas del runtime

| Variable | Uso |
| --- | --- |
| `ORDER_ALLOWED_ORIGINS` | Lista separada por comas de orígenes HTTPS exactos, por ejemplo `https://tienda.example` sin barra final. |
| `TURNSTILE_SECRET` | Clave secreta del servidor de Turnstile. |
| `TURNSTILE_HOSTNAME` | Hostname exacto del sitio donde se resuelve el desafío, sin esquema ni puerto. |
| `ORDER_GATEWAY_SECRET` | Secreto aleatorio compartido exclusivamente con el proxy confiable. |
| `ORDER_RATE_LIMIT_ENFORCED` | `true` solo después de implementar y comprobar los límites en el gateway. Es una **declaración del operador**, no demuestra por sí misma que exista el límite. |
| `SUPABASE_URL` | URL privada de la API Supabase utilizada por la función. Proteger transporte y acceso. |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave privilegiada, accesible solo al runtime del servidor. |

Si falta cualquier valor requerido o el origen no es HTTPS, el endpoint responde 503 y no crea solicitudes. Las políticas de la puerta de enlace, TLS, límites y acceso por red deben revisarse antes de establecer `ORDER_RATE_LIMIT_ENFORCED=true`. Para clientes anónimos debe configurarse la verificación de JWT del gateway de Supabase de manera compatible con este endpoint únicamente, sin debilitar otros recursos; el gateway y Turnstile siguen siendo obligatorios.

## Contrato del cliente

`POST` JSON: `{ requestId, customerName, customerPhone, deliveryAddress?, notes?, lines: [{ variantId, quantity }], turnstileToken }`. Sin precios enviados por el navegador: la base recupera los precios y variantes vigentes. Hasta 50 variantes distintas, cantidad entera de 1 a 999, máximo 16 KiB en la solicitud. `requestId` y cada `variantId` son UUID. El servidor valida de nuevo los datos y devuelve `{reference, status, lines}` con nombres, variantes, cantidad, precio unitario en unidades menores como cadena y moneda.

Ante timeout o fallo de red, volver a intentar con el **mismo UUID y exactamente los mismos datos** del pedido, y un token Turnstile nuevo. El RPC evita duplicados para el mismo UUID y rechaza reutilizarlo con un pedido diferente. No abrir WhatsApp hasta recibir una respuesta exitosa; el mensaje preparado debe aclarar que precios y disponibilidad están sujetos a confirmación. Nunca registrar el estado como mensaje enviado automáticamente.

## Verificación

```sh
node --test supabase/functions/create-order/handler.test.mjs
```

Las pruebas usan `fetch` simulado. Antes de producción son necesarias pruebas en la versión desplegada de Supabase y Deno con proxy real, límites globales y por IP, intentos directos, cabeceras falsas, CORS, tokens válidos/expirados/reutilizados, reintentos concurrentes, fallos de red y secretos ausentes. También debe revisarse la configuración de logs y el aislamiento efectivo del endpoint.
