import { createClient } from '@supabase/supabase-js';

export function getSupabaseConfig(env = process.env) {
  const url = env.SUPABASE_URL || '';
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '';
  return { url, key };
}

export function createServiceClient(env = process.env) {
  const { url, key } = getSupabaseConfig(env);
  if (!url || !key) return null;

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
