import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../supabase/functions/create-order/handler.mjs';
import { OrderRateLimiter } from './order-rate-limit.mjs';

const MIME = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.ico':'image/x-icon', '.woff2':'font/woff2', '.txt':'text/plain; charset=utf-8' };
const MAX_BODY = 16 * 1024;
const COMMON = { 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'strict-origin-when-cross-origin', 'X-Frame-Options':'DENY' };

export function createShopServer({ env = process.env, dist = resolve(dirname(fileURLToPath(import.meta.url)), '../dist'), limiter, fetcher = fetch } = {}) {
  // Never trust X-Forwarded-For/CF-Connecting-IP: the origin can be reached on LAN.
  // Visitors behind the same reverse proxy therefore share the conservative limit.
  limiter ||= new OrderRateLimiter(env.ORDER_RATE_LIMIT_FILE || '/app/data/order-rate-limits.sqlite');
  const origins = (env.ORDER_ALLOWED_ORIGINS || '').split(',').map(v => v.trim()).filter(Boolean);
  let active = 0;
  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { ...COMMON, 'Content-Type':'application/json', 'Cache-Control':'no-store', ...headers });
    res.end(body == null ? undefined : JSON.stringify(body));
  };
  const server = createServer({ maxHeaderSize: 8192, requestTimeout: 15000, headersTimeout: 10000, keepAliveTimeout: 5000 }, async (req, res) => {
    // Also time out bodies that deliberately drip below the byte limit.
    req.setTimeout(15000, () => req.destroy());
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/health') {
        return send(res, req.method === 'GET' || req.method === 'HEAD' ? 200 : 405, { status:'ok' });
      }
      if (url.pathname === '/api/orders') {
        const origin = req.headers.origin;
        const cors = origins.includes(origin) ? { 'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Methods':'POST, OPTIONS', 'Access-Control-Allow-Headers':'content-type', 'Access-Control-Expose-Headers':'Retry-After', Vary:'Origin' } : { Vary:'Origin' };
        if (!origins.includes(origin)) return send(res, 403, { error:'Acceso denegado' }, cors);
        if (req.method === 'OPTIONS') return send(res, 204, null, cors);
        if (req.method !== 'POST') return send(res, 405, { error:'Método no permitido' }, cors);
        if (active >= 8) return send(res, 503, { error:'Servicio ocupado' }, { ...cors, 'Retry-After':'10' });
        let allowance;
        try { allowance = limiter.consume(req.socket.remoteAddress); } catch { return send(res, 503, { error:'Servicio no disponible' }, cors); }
        if (!allowance.allowed) return send(res, 429, { error:'Espera un momento antes de reintentar' }, { ...cors, 'Retry-After':String(allowance.retryAfter) });
        if (Number(req.headers['content-length'] || 0) > MAX_BODY) return send(res, 413, { error:'Solicitud demasiado grande' }, { ...cors, Connection:'close' });
        active++;
        try {
          const chunks = []; let size = 0;
          for await (const chunk of req) {
            size += chunk.length;
            if (size > MAX_BODY) { send(res, 413, { error:'Solicitud demasiado grande' }, { ...cors, Connection:'close' }); return; }
            chunks.push(chunk);
          }
          const request = new Request('http://runtime/api/orders', { method:'POST', headers:{ origin, 'content-type':req.headers['content-type'] || '' }, body:Buffer.concat(chunks) });
          const response = await handle(request, env, fetcher, { trustedRuntime:true });
          res.writeHead(response.status, { ...COMMON, ...cors, ...Object.fromEntries(response.headers) });
          res.end(Buffer.from(await response.arrayBuffer()));
        } finally { active--; }
        return;
      }
      if (url.pathname.startsWith('/api/')) return send(res, 404, { error:'No encontrado' });
      if (!['GET','HEAD'].includes(req.method)) return send(res, 405, { error:'Método no permitido' });
      let path;
      try { path = decodeURIComponent(url.pathname); } catch { return send(res, 400, { error:'Ruta inválida' }); }
      if (path.includes('\0') || path.split('/').some(part => part.startsWith('.'))) return send(res, 404, { error:'No encontrado' });
      let file = resolve(dist, `.${path}`);
      if (!file.startsWith(resolve(dist) + sep)) file = resolve(dist, 'index.html');
      let info;
      try { info = await stat(file); } catch { /* React route below */ }
      if (!info?.isFile()) {
        if (path.startsWith('/assets/') || path.startsWith('/products/') || extname(path)) return send(res, 404, { error:'No encontrado' });
        file = resolve(dist, 'index.html'); info = await stat(file);
      }
      res.writeHead(200, { ...COMMON, 'Content-Type':MIME[extname(file)] || 'application/octet-stream', 'Content-Length':info.size, 'Cache-Control':path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(file); stream.on('error', () => res.destroy()); stream.pipe(res);
    } catch { if (!res.headersSent) send(res, 503, { error:'Servicio no disponible' }); else res.destroy(); }
  });
  server.once('close', () => limiter.close?.());
  server.maxConnections = 100;
  server.maxRequestsPerSocket = 100;
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createShopServer();
  server.listen(Number(process.env.PORT || 80), '0.0.0.0', () => console.log('Store runtime ready'));
  for (const signal of ['SIGTERM','SIGINT']) process.on(signal, () => { server.close(() => process.exit(0)); setTimeout(() => process.exit(1), 15000).unref(); });
}
