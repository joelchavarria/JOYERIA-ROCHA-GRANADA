const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY = 16 * 1024;
const TOKEN_LIMIT = 2048;
const allowedKeys = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).every((key) => keys.includes(key));
const safeString = (v, min, max) => typeof v === 'string' && v.trim().length >= min && v.trim().length <= max;
const optional = (v, max) => v == null || (typeof v === 'string' && v.trim().length <= max);

function readConfig(env, trustedRuntime) {
  try {
    const origins = (env.ORDER_ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!origins.length || origins.some(v => new URL(v).origin !== v || !v.startsWith('https://'))) return null;
    const supabase = new URL(env.SUPABASE_URL);
    if (!['http:', 'https:'].includes(supabase.protocol) || supabase.username || supabase.password || supabase.search || supabase.hash) return null;
    const turnstileRequired = !trustedRuntime || !!env.TURNSTILE_SECRET || !!env.TURNSTILE_HOSTNAME;
    if (!env.SUPABASE_SERVICE_ROLE_KEY) return null;
    if (!trustedRuntime && (!env.ORDER_GATEWAY_SECRET || env.ORDER_GATEWAY_SECRET.length < 32 || env.ORDER_RATE_LIMIT_ENFORCED !== 'true')) return null;
    if (turnstileRequired && (!env.TURNSTILE_SECRET || !env.TURNSTILE_HOSTNAME || !/^[a-z0-9.-]+$/i.test(env.TURNSTILE_HOSTNAME))) return null;
    return { origins, supabase: supabase.toString().replace(/\/$/, ''), secret: env.SUPABASE_SERVICE_ROLE_KEY,
      turnstile: turnstileRequired ? env.TURNSTILE_SECRET : null, hostname: env.TURNSTILE_HOSTNAME?.toLowerCase(), gateway: env.ORDER_GATEWAY_SECRET };
  } catch { return null; }
}

async function equalsSecret(a, b) {
  if (typeof a !== 'string' || a.length > 512) return false;
  const encoder = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', encoder.encode(a)), crypto.subtle.digest('SHA-256', encoder.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let different = 0;
  for (let i = 0; i < u.length; i++) different |= u[i] ^ v[i];
  return different === 0;
}

async function bodyJson(request) {
  if (!request.body || Number(request.headers.get('content-length') || '0') > MAX_BODY) throw Error('size');
  const reader = request.body.getReader();
  const chunks = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BODY) { await reader.cancel(); throw Error('size'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const data = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
}

function validate(input, turnstileRequired) {
  if (!allowedKeys(input, ['requestId','customerName','customerPhone','deliveryAddress','notes','lines','turnstileToken']) ||
    typeof input.requestId !== 'string' || !UUID.test(input.requestId) ||
    !safeString(input.customerName, 1, 120) || !safeString(input.customerPhone, 7, 30) ||
    !/^[+0-9 ().-]+$/.test(input.customerPhone.trim()) || !/^[0-9]{7,15}$/.test(input.customerPhone.replace(/[^0-9]/g, '')) ||
    !optional(input.deliveryAddress, 500) || !optional(input.notes, 1000) ||
    (turnstileRequired ? !safeString(input.turnstileToken, 1, TOKEN_LIMIT) : !optional(input.turnstileToken, TOKEN_LIMIT)) || !Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 50) return null;
  const seen = new Set();
  for (const line of input.lines) {
    if (!allowedKeys(line, ['variantId','quantity']) || typeof line.variantId !== 'string' || !UUID.test(line.variantId) ||
      !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 999 || seen.has(line.variantId.toLowerCase())) return null;
    seen.add(line.variantId.toLowerCase());
  }
  return { p_request_id: input.requestId.toLowerCase(), p_customer_name: input.customerName.trim(),
    p_customer_phone: input.customerPhone.trim(), p_delivery_address: input.deliveryAddress?.trim() || null,
    p_notes: input.notes?.trim() || null,
    p_lines: input.lines.map(({variantId, quantity}) => ({variant_id: variantId.toLowerCase(), quantity})) };
}

// The network must restrict access to a trusted reverse proxy. The proxy strips
// client-supplied X-Order-Gateway-Secret and adds its own after enforcing limits.
export async function handle(request, env, fetcher = fetch, { trustedRuntime = false } = {}) {
  // Only the integrated HTTP server sets trustedRuntime, after enforcing its limits.
  // It is a function argument, never a header or a public environment switch.
  const cfg = readConfig(env, trustedRuntime);
  const response = (status, body, origin) => new Response(body === null ? null : JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Vary': 'Origin',
      ...(origin ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'content-type' } : {}) } });
  if (!cfg) return response(503, {error:'Servicio no disponible'});
  const origin = request.headers.get('origin');
  if (!origin || !cfg.origins.includes(origin)) return response(403, {error:'Acceso denegado'});
  if (!trustedRuntime && !(await equalsSecret(request.headers.get('x-order-gateway-secret'), cfg.gateway))) return response(403, {error:'Acceso denegado'}, origin);
  if (request.method === 'OPTIONS') return response(204, null, origin);
  if (request.method !== 'POST') return response(405, {error:'Método no permitido'}, origin);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) return response(415, {error:'Formato no admitido'}, origin);
  let input, args;
  try { input = await bodyJson(request); args = validate(input, !!cfg.turnstile); } catch { return response(400, {error:'Solicitud inválida'}, origin); }
  if (!args) return response(400, {error:'Solicitud inválida'}, origin);
  try {
    if (cfg.turnstile) {
    const verification = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: {'content-type':'application/json'}, signal: AbortSignal.timeout(5000),
      body: JSON.stringify({secret:cfg.turnstile, response:input.turnstileToken}) });
    if (!verification.ok) return response(503, {error:'Verificación no disponible'}, origin);
    const challenge = await verification.json();
    if (challenge.success !== true || challenge.hostname?.toLowerCase() !== cfg.hostname || challenge.action !== 'order_request')
      return response(403, {error:'Verificación rechazada'}, origin);
    }
    const rpc = await fetcher(`${cfg.supabase}/rest/v1/rpc/create_order_request`, {
      method:'POST', headers:{'content-type':'application/json', apikey:cfg.secret, authorization:`Bearer ${cfg.secret}`, 'user-agent': 'Mozilla/5.0 (compatible; RochaOrderService/1.0)'},
      signal:AbortSignal.timeout(10000), body:JSON.stringify(args) });
    if (!rpc.ok) return response(rpc.status >= 500 ? 503 : 409, {error:'No se pudo crear la solicitud'}, origin);
    const data = await rpc.json();
    if (!data || typeof data.reference !== 'string' || !['requested','in_conversation','confirmed','completed','cancelled'].includes(data.status) || !Array.isArray(data.lines)) throw Error('bad response');
    // Explicit allowlist: never return customer data or arbitrary database fields.
    return response(200, {reference:data.reference, status:data.status, lines:data.lines.map(line => ({
      product_name:line.product_name, variant_label:line.variant_label, quantity:line.quantity,
      unit_price_minor:line.unit_price_minor, currency:line.currency }))}, origin);
  } catch { return response(503, {error:'Servicio no disponible'}, origin); }
}
