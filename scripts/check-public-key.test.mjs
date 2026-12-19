import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { assertPublicSupabaseKey, assertPublicViteEnvironment } from './check-public-key.mjs';

const jwt = (payload) => `header.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`;
test('permite clave pública, anon y variable vacía', () => {
  for (const value of ['', undefined, 'sb_publishable_example', jwt({role:'anon'})]) assert.doesNotThrow(() => assertPublicSupabaseKey(value));
});
test('no permite una clave privilegiada en otra variable pública', () => {
  assert.throws(() => assertPublicViteEnvironment({ VITE_OTRA: jwt({role:'service_role'}) }), /clave pública/);
  assert.doesNotThrow(() => assertPublicViteEnvironment({ VITE_URL: 'https://example.devtester.lat/path' }));
});
test('rechaza claves secretas y JWT privilegiados sin mostrar el valor', () => {
  for (const value of ['sb_secret_no_publicar', jwt({role:'service_role'}), 'x.invalid-json.y']) {
    assert.throws(() => assertPublicSupabaseKey(value), error => !error.message.includes(value) && /clave pública/.test(error.message));
  }
});
test('vite build falla antes de generar la aplicación con una clave privilegiada', () => {
  const fakeKey = jwt({role:'service_role'});
  const result = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], {
    cwd: new URL('..', import.meta.url), env: {...process.env, VITE_SUPABASE_ANON_KEY: fakeKey}, encoding:'utf8', timeout:30000,
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /clave pública/);
  assert.ok(!result.stdout.includes(fakeKey) && !result.stderr.includes(fakeKey));
});
