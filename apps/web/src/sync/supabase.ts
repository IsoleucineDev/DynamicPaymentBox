import { createClient } from '@supabase/supabase-js';
import type { CredencialesConector } from './conector';

const url = import.meta.env.VITE_SUPABASE_URL ?? '';
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '';

export const supabase = createClient(url, anonKey);

// El id de fila en `usuarios` está pensado para coincidir con
// auth.users.id de Supabase (ver packages/esquema-db, migración 0001) — por
// eso session.user.id sirve directo como X-Usuario-Id contra nuestra API.
export async function obtenerCredenciales(): Promise<CredencialesConector | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) return null;
  return { token: data.session.access_token, usuarioId: data.session.user.id };
}
