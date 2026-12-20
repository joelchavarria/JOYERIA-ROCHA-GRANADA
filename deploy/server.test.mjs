import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OrderRateLimiter } from './order-rate-limit.mjs';
import { createShopServer } from './server.mjs';

const env = { ORDER_ALLOWED_ORIGINS:'https://shop.example', SUPABASE_URL:'https://supabase.example', SUPABASE_SERVICE_ROLE_KEY:'only-on-server' };
const payload = { requestId:'a0000000-0000-0000-0000-000000000001', customerName:'TEST CUSTOMER', customerPhone:'+15555550199', lines:[{variantId:'b0000000-0000-0000-0000-000000000001',quantity:2}] };
const headers = { origin:'https://shop.example', 'content-type':'application/json' };
async function fixture(t, options = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'rocha-runtime-'));
  const dist = join(folder, 'dist'); mkdirSync(join(dist,'assets'), {recursive:true});
  writeFileSync(join(dist,'index.html'),'<h1>Store</h1>'); writeFileSync(join(dist,'assets/app.js'),'console.log("store")');
  const limiter = new OrderRateLimiter(join(folder,'limits.json'),options.limits);
  const calls=[];
  const server = createShopServer({env:options.env || env, dist, limiter, fetcher:async (url, opts) => {
    calls.push({url,opts});
    if(options.fail) throw Error('Offline');
    return Response.json({reference:'P-TEST',status:'requested',customer_phone:'not-allowed',lines:[{product_name:'Ring',variant_label:'Gold / 7',quantity:2,unit_price_minor:'12500',currency:'NIO'}]});
  }});
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(async()=> { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); rmSync(folder,{recursive:true,force:true}); });
  const base=`http://127.0.0.1:${server.address().port}`;
  const post=(body=payload,extra={})=>fetch(base+'/api/orders',{method:'POST',headers:{...headers,...extra},body:JSON.stringify(body)});
  return {base,post,calls};
}
test('persistent peer and global limits survive reconstruction; windows expire', t=>{
  const folder=mkdtempSync(join(tmpdir(),'rocha-limit-'));t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const file=join(folder,'state.json');const limits={peerMinute:2,peerHour:3,globalMinute:3,globalHour:4};
  const limiter=new OrderRateLimiter(file,limits);
  assert.equal(limiter.consume('peer-a',1000).allowed,true);
  assert.equal(limiter.consume('peer-a',1001).allowed,true);
  const second = new OrderRateLimiter(file,limits);
  assert.equal(second.consume('peer-a',1002).allowed,false);
  second.close();
  assert.equal(limiter.consume('peer-b',1003).allowed,true);
  assert.equal(limiter.consume('peer-c',1004).allowed,false);
  assert.equal(limiter.consume('peer-a',61000).allowed,true);
  assert.equal(limiter.consume('peer-a',61001).allowed,false);
  assert.equal(limiter.consume('peer-c',61002).allowed,false);
  assert.equal(limiter.consume('peer-a',3601000).allowed,true);
  limiter.close();
});
test('bad persistent state fails closed',t=>{
  const folder=mkdtempSync(join(tmpdir(),'rocha-limit-'));t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const file=join(folder,'state.json');writeFileSync(file,'corrupt');
  assert.throws(()=>new OrderRateLimiter(file),/Cannot load/);
});
test('public request calls RPC with server prices and returns only after persisted response',async t=>{
  const {post,calls}=await fixture(t);const response=await post();
  assert.equal(response.status,200);assert.equal(calls.length,1);
  assert.equal(calls[0].url,'https://supabase.example/rest/v1/rpc/create_order_request');
  assert.equal(calls[0].opts.headers.apikey,env.SUPABASE_SERVICE_ROLE_KEY);
  assert.deepEqual(JSON.parse(calls[0].opts.body).p_lines,[{variant_id:payload.lines[0].variantId,quantity:2}]);
  const body=await response.json();assert.equal(body.reference,'P-TEST');assert.equal(body.customer_phone,undefined);
  assert.equal(JSON.stringify(body).includes(env.SUPABASE_SERVICE_ROLE_KEY),false);
  assert.equal(response.headers.get('cache-control'),'no-store');
});
test('origin, payload and content-size failures never call RPC',async t=>{
  const {post,calls,base}=await fixture(t);
  assert.equal((await post(payload,{origin:'https://evil.example'})).status,403);
  assert.equal((await post({...payload,lines:[{...payload.lines[0],price:1}]})).status,400);
  assert.equal((await post({...payload,notes:'x'.repeat(17000)})).status,413);
  const preflight=await fetch(base+'/api/orders',{method:'OPTIONS',headers});assert.equal(preflight.status,204);
  assert.equal(calls.length,0);
});
test('spoofed forwarding headers cannot avoid peer limits',async t=>{
  const {post,calls}=await fixture(t,{limits:{peerMinute:1,peerHour:2,globalMinute:3,globalHour:4}});
  assert.equal((await post(payload,{'x-forwarded-for':'1.2.3.4','cf-connecting-ip':'1.2.3.4'})).status,200);
  const denied=await post(payload,{'x-forwarded-for':'5.6.7.8','cf-connecting-ip':'5.6.7.8'});
  assert.equal(denied.status,429);assert.ok(Number(denied.headers.get('retry-after'))>0);assert.equal(calls.length,1);
});
test('upstream failure does not manufacture a successful order',async t=>{
  const {post}=await fixture(t,{fail:true});assert.equal((await post()).status,503);
});
test('missing credentials and partial Turnstile configuration fail closed',async t=>{
  const missing=await fixture(t,{env:{...env,SUPABASE_SERVICE_ROLE_KEY:''}});assert.equal((await missing.post()).status,503);assert.equal(missing.calls.length,0);
  const partial=await fixture(t,{env:{...env,TURNSTILE_HOSTNAME:'shop.example'}});assert.equal((await partial.post()).status,503);assert.equal(partial.calls.length,0);
});
test('SPA routes, assets, missing paths and health behave correctly',async t=>{
  const {base}=await fixture(t);
  assert.equal(await (await fetch(base+'/gestion-rocha')).text(),'<h1>Store</h1>');
  const asset=await fetch(base+'/assets/app.js');assert.equal(asset.status,200);assert.match(asset.headers.get('cache-control'),/immutable/);
  assert.equal((await fetch(base+'/assets/missing.js')).status,404);
  assert.equal((await fetch(base+'/.env')).status,404);
  assert.equal((await fetch(base+'/api/missing')).status,404);
  assert.equal((await fetch(base+'/api/health')).status,200);
  const head=await fetch(base+'/',{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
});
test('separate limiter connections share committed counts', t=>{
  const folder=mkdtempSync(join(tmpdir(),'rocha-shared-limit-'));
  const file=join(folder,'state.sqlite');const limits={peerMinute:2,peerHour:3,globalMinute:3,globalHour:4};
  const first=new OrderRateLimiter(file,limits), second=new OrderRateLimiter(file,limits);
  t.after(()=>{first.close();second.close();rmSync(folder,{recursive:true,force:true});});
  assert.equal(first.consume('shared-proxy',1000).allowed,true);
  assert.equal(second.consume('shared-proxy',1001).allowed,true);
  assert.equal(first.consume('shared-proxy',1002).allowed,false);
});
