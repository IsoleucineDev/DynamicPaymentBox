import { createClient } from '@supabase/supabase-js';
import type { CredencialesConector } from './conector';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// createClient() exige una URL http(s) no vacía — sin esto explota al
// importar el módulo (pantalla en blanco) en vez de dejar que se vea la
// pantalla de login mientras la cuenta de Supabase todavía no existe (ver
// infra/supabase/README.md). Con el placeholder, la app carga normal y el
// login falla con un error de red legible en vez de un crash silencioso.
export const supabase = createClient(url || 'https://supabase-no-configurado.invalid', anonKey || 'sin-configurar');

// El id de fila en `usuarios` está pensado para coincidir con
// auth.users.id de Supabase (ver packages/esquema-db, migración 0001) — por
// eso session.user.id sirve directo como X-Usuario-Id contra nuestra API.
export async function obtenerCredenciales(): Promise<CredencialesConector | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) return null;
  return { token: data.session.access_token, usuarioId: data.session.user.id };
}
