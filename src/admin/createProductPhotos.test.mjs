import {test} from 'node:test';
import assert from 'node:assert/strict';
import {uploadNewProductPhotos} from './createProductPhotos.ts';
const pid='10000000-0000-0000-0000-000000000001';
const queue=()=>[1,2].map(i=>({id:`20000000-0000-0000-0000-00000000000${i}`,file:new File(['original image'],`${i}.png`,{type:'image/png'})}));
const encode=async file=>({blob:new Blob([file.name],{type:'image/webp'}),extension:'webp'});

test('all selected images are compressed and uploaded before registering references',async()=>{
  const calls=[],items=queue();
  await uploadNewProductPhotos(pid,items,{upload:async(path,blob)=>{assert.equal(blob.type,'image/webp');calls.push('upload')},download:async()=>{throw Error()},register:async paths=>{calls.push('register');assert.equal(paths.length,2)}},encode);
  assert.deepEqual(calls,['upload','upload','register']);assert.ok(items.every(x=>x.uploaded));
});
test('a partial failure retries the same paths without uploading completed photos again',async()=>{
  const items=queue(),calls=[];let fail=true;let registrations=0;
  const api={upload:async path=>{calls.push(path);if(path.includes(items[1].id)&&fail)throw Error('offline')},download:async()=>{throw Error('not saved')},register:async()=>{registrations++}};
  await assert.rejects(uploadNewProductPhotos(pid,items,api,encode));assert.equal(registrations,0);
  fail=false;await uploadNewProductPhotos(pid,items,api,encode);
  assert.equal(calls.length,3);assert.equal(calls[1],calls[2]);assert.equal(registrations,1);
});
test('lost storage response is accepted only when downloaded bytes match the compressed image',async()=>{
  const items=queue().slice(0,1);let registered=0;
  await uploadNewProductPhotos(pid,items,{upload:async()=>{throw Error('response lost')},download:async()=>new Blob(['1.png'],{type:'image/webp'}),register:async()=>{registered++}},encode);
  assert.equal(registered,1);
  await assert.rejects(uploadNewProductPhotos(pid,queue().slice(0,1),{upload:async()=>{throw Error()},download:async()=>new Blob(['wrong'],{type:'image/webp'}),register:async()=>{throw Error('must not register')}},encode),/No se confirmó/);
});
test('uncertain reference save retries identical paths without new uploads',async()=>{
  const items=queue();let uploads=0;const registrations=[];
  const api={upload:async()=>{uploads++},download:async()=>{throw Error()},register:async paths=>{registrations.push(paths);if(registrations.length===1)throw Error('response lost')}};
  await assert.rejects(uploadNewProductPhotos(pid,items,api,encode));await uploadNewProductPhotos(pid,items,api,encode);
  assert.equal(uploads,2);assert.deepEqual(registrations[0],registrations[1]);
});
test('one to four photos required before any storage action',async()=>{
  for(const items of [[],[...queue(),...queue(),...queue()]])await assert.rejects(uploadNewProductPhotos(pid,items,{upload:async()=>assert.fail(),download:async()=>assert.fail(),register:async()=>assert.fail()},encode),/una a cuatro/);
});
