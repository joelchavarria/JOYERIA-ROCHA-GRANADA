# Runtime de la tienda y pedidos

El Dockerfile compila Vite y sirve `dist` con `deploy/server.mjs`, Node 22.13 o posterior, sin dependencias npm de servidor. El proceso corre como `node` (UID 1000). La API pública `POST /api/orders` comparte origen con la tienda; no se exponen credenciales de servidor al navegador. `GET /api/health` comprueba que el proceso responde. El servidor no envía WhatsApp ni llama a una API de mensajería.

## Variables en Coolify

De compilación, públicas:

- `VITE_ORDER_ENDPOINT_URL=https://joyeriarocha.devtester.lat/api/orders`.
- Las variables existentes `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
- `VITE_TURNSTILE_SITE_KEY` solo si se provisiona Turnstile en ambos lados.

Solo de ejecución, **nunca de compilación**:

- `ORDER_ALLOWED_ORIGINS=https://joyeriarocha.devtester.lat` (orígenes HTTPS exactos, separados por comas).
- `SUPABASE_URL=https://supabase-rocha.devtester.lat`.
- `SUPABASE_SERVICE_ROLE_KEY`: clave privilegiada de esta instancia. Guardar como secreto en Coolify; no mostrar ni registrar.
- `ORDER_RATE_LIMIT_FILE=/app/data/order-rate-limits.sqlite`.
- `PORT=80` (valor por defecto y puerto configurado en Docker).
- Opcionalmente, ambos `TURNSTILE_SECRET` y `TURNSTILE_HOSTNAME`. Configuración parcial falla cerrada; si se activa, el frontend debe tener la site key correspondiente.

Montar almacenamiento local persistente en `/app/data`, escribible por UID/GID 1000. Contiene el archivo SQLite, su WAL y el archivo de memoria compartida. No eliminar estos archivos al desplegar ni montar solo el archivo principal. No usar un volumen de red para SQLite WAL. El proceso falla si el almacenamiento no se puede abrir; las escrituras de pedidos fallan con 503 si no se puede persistir el límite. Coolify debe preservar el volumen durante los despliegues.

## Límites y confianza

El servidor aplica límites persistentes de 15 intentos por minuto y 120 por hora por dirección del socket, y 30/minuto y 300/hora globales. Cuenta intentos POST, incluso si el contenido luego resulta inválido. Los límites usan ventanas fijas, por lo que existe el margen habitual al cambiar de ventana. SQLite serializa los contadores entre procesos solapados durante un despliegue en el mismo host. Un límite alcanzado produce 429 con `Retry-After`.

**No se confía en `X-Forwarded-For` ni `CF-Connecting-IP`.** Si todas las visitas pasan por un mismo proxy, comparten el límite por socket. Es una limitación deliberada para impedir que un acceso directo desde la LAN falsifique su dirección; puede afectar a visitantes legítimos si aumenta el tráfico. Para escalar conviene aislar el origen, autenticar el proxy y entonces usar una IP verificada. Turnstile es una protección opcional adicional; estos límites no sustituyen defensa de red contra una inundación volumétrica.

También se limitan los cuerpos a 16 KiB, ocho operaciones simultáneas, conexiones, cabeceras y tiempos de lectura. Los contadores guardan un identificador salado de la dirección; no guardan nombres, teléfonos, direcciones de entrega ni cuerpos de pedidos. El runtime no registra cuerpos ni credenciales. La API responde sin caché y con CORS exacto; CORS no autentica clientes automatizados.

## Persistencia y venta

El handler llama a `create_order_request` con el UUID de intento. La función SQL valida variantes, disponibilidad y precios vigentes y conserva el resultado para reintentos con el mismo UUID y datos. Una respuesta exitosa solo se devuelve después de recibir el resultado de la base. No hay reserva ni descuento de inventario al solicitar: la venta confirmada ejecuta esa operación aparte y en una transacción.

El cliente debe mostrar el enlace de WhatsApp únicamente después del éxito, y conservar UUID y datos ante timeout o 503. Mostrar el enlace no significa que el mensaje se haya enviado. No se realizan envíos automáticos.

## Verificación local

```sh
node --test deploy/server.test.mjs supabase/functions/create-order/handler.test.mjs
```

Estas pruebas usan Supabase simulado: cubren límites persistentes, conexiones compartidas, rechazo de cabeceras falsas, CORS, payload y tamaños, rutas estáticas y fallos upstream. No certifican un despliegue ni el flujo de venta real. El equipo debe comprobar en la instancia el pedido, su reintento y el descuento único, sin abrir ni enviar WhatsApp durante las pruebas.
