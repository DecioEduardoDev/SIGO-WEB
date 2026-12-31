import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && anonKey);

// Só URL + chave pública (anon/publishable). Segredos ficam nas Edge Functions.
export const supabase = supabaseConfigured ? createClient(url!, anonKey!) : null;
