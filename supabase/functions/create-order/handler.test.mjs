import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { handle } from './handler.mjs';

globalThis.crypto ||= webcrypto;
const env = { ORDER_ALLOWED_ORIGINS:'https://shop.example', SUPABASE_URL:'http://internal-supabase:8000',
  SUPABASE_SERVICE_ROLE_KEY:'server-secret', TURNSTILE_SECRET:'turnstile-secret', TURNSTILE_HOSTNAME:'shop.example',
  ORDER_GATEWAY_SECRET:'a'.repeat(40), ORDER_RATE_LIMIT_ENFORCED:'true' };
const payload = { requestId:'a0000000-0000-0000-0000-000000000001', customerName:'Example', customerPhone:'+505 8888-8888',
  deliveryAddress:'Example', lines:[{variantId:'b0000000-0000-0000-0000-000000000001',quantity:1}], turnstileToken:'token' };
const req = (body = payload, override = {}) => new Request('https://api.example/orders', {method:'POST',
  headers:{origin:'https://shop.example','content-type':'application/json','x-order-gateway-secret':env.ORDER_GATEWAY_SECRET,...override}, body:JSON.stringify(body)});
test('fails closed for missing protection and denies untrusted origin or gateway', async () => {
  assert.equal((await handle(req(), {...env,ORDER_RATE_LIMIT_ENFORCED:''})).status,503);
  assert.equal((await handle(req(payload,{origin:'https://evil.example'}),env)).status,403);
  assert.equal((await handle(req(payload,{'x-order-gateway-secret':'not-secret'}),env)).status,403);
});
test('preflight is allowed only through trusted proxy and allowed origin', async () => {
  const response = await handle(new Request('https://api.example/orders', {method:'OPTIONS',headers:{origin:'https://shop.example','x-order-gateway-secret':env.ORDER_GATEWAY_SECRET}}),env);
  assert.equal(response.status,204); assert.equal(response.headers.get('access-control-allow-origin'),'https://shop.example');
});
test('rejects duplicates, untrusted prices and oversized payload before contacting providers', async () => {
  const noFetch = () => { throw Error('must not call'); };
  assert.equal((await handle(req({...payload,lines:[payload.lines[0],payload.lines[0]]}),env,noFetch)).status,400);
  assert.equal((await handle(req({...payload,lines:[{...payload.lines[0],price:1}]}),env,noFetch)).status,400);
  assert.equal((await handle(req({...payload,notes:'a'.repeat(17000)}),env,noFetch)).status,400);
});
test('refuses failed or mismatched Turnstile challenge', async () => {
  const response = await handle(req(),env,async () => Response.json({success:true,hostname:'other.example',action:'order_request'}));
  assert.equal(response.status,403);
});
test('valid request verifies Turnstile and invokes RPC server side with safe response fields', async () => {
  let calls = 0;
  const response = await handle(req(),env,async (url, options) => {
    calls++;
    if (calls === 1) {
      assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
      assert.deepEqual(JSON.parse(options.body),{secret:'turnstile-secret',response:'token'});
      return Response.json({success:true,hostname:'shop.example',action:'order_request'});
    }
    assert.equal(url,'http://internal-supabase:8000/rest/v1/rpc/create_order_request');
    assert.equal(options.headers.apikey,'server-secret');
    assert.deepEqual(JSON.parse(options.body).p_lines,[{variant_id:payload.lines[0].variantId,quantity:1}]);
    return Response.json({reference:'P-1',status:'requested',customer_phone:'must-not-leak',lines:[{product_name:'Anillo',variant_label:'7',quantity:1,unit_price_minor:'100',currency:'NIO',hidden:'no'}]});
  });
  assert.equal(calls,2); assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{reference:'P-1',status:'requested',lines:[{product_name:'Anillo',variant_label:'7',quantity:1,unit_price_minor:'100',currency:'NIO'}]});
  assert.equal(response.headers.get('cache-control'),'no-store');
});
