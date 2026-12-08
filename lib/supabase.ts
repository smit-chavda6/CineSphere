import type { SupabaseClient } from '@supabase/supabase-js';

const RAW = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
// Accepts the full address or just the project id (the part before ".supabase.co").
const URL = RAW && !RAW.includes('://') ? `https://${RAW.replace(/\.supabase\.co$/, '')}.supabase.co` : RAW;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** False when the two public keys are not set: the site then works exactly as before, with no account. */
export const syncAvailable = Boolean(URL && KEY);

/** Google sign-in needs its own setup in Supabase, so its button shows only when this is set. */
export const googleAvailable = syncAvailable && process.env.NEXT_PUBLIC_SUPABASE_GOOGLE === '1';

let client: Promise<SupabaseClient> | null = null;

/**
 * The Supabase client, loaded on first use so it stays out of the first page's JavaScript.
 * Both keys are public by design: what protects each person's data is the database rule
 * that a signed-in person can only touch their own row (see supabase/schema.sql).
 */
export function supabase(): Promise<SupabaseClient> | null {
  if (!syncAvailable || typeof window === 'undefined') return null;
  client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(URL!, KEY!));
  return client;
}
