import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
function publicKey(value: string): boolean {
  if (value.startsWith('sb_secret_')) return false;
  try {
    if (value.split('.').length === 3) {
      const payload = JSON.parse(atob(value.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      return payload.role !== 'service_role';
    }
  } catch { return false; }
  return true;
}
function validUrl(value: string): boolean {
  try { const parsed = new URL(value); return parsed.protocol === 'https:' || (parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)); } catch { return false; }
}
export const adminClient = url && key && validUrl(url) && publicKey(key)
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
