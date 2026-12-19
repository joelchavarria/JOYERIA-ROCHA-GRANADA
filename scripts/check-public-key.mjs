// Only public Supabase keys may be embedded in the browser bundle.
// This is a guard against configuration mistakes, not a JWT verification step.
export function assertPublicSupabaseKey(raw) {
  const key = (raw ?? '').trim();
  if (!key) return;
  const fail = () => { throw new Error('Las variables VITE_ solo admiten una clave pública de Supabase, no una clave privilegiada.'); };
  if (/^sb_secret_/i.test(key)) fail();
  const parts = key.split('.');
  if (parts.length !== 3) return;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return fail();
    if (String(payload.role ?? '').toLowerCase() === 'service_role') return fail();
  } catch {
    // A malformed JWT must not silently pass this check. Never include its value.
    return fail();
  }
}

// Other VITE_ settings are also public; inspect obvious key-shaped values there.
export function assertPublicViteEnvironment(env) {
  assertPublicSupabaseKey(env.VITE_SUPABASE_ANON_KEY);
  for (const [name, value] of Object.entries(env)) {
    if (name === 'VITE_SUPABASE_ANON_KEY' || typeof value !== 'string') continue;
    const trimmed = value.trim();
    if (/^sb_secret_/i.test(trimmed) || /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(trimmed)) {
      assertPublicSupabaseKey(trimmed);
    }
  }
}
