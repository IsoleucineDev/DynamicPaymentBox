import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../sync/supabase';
import { conectarSync, powersync } from '../sync/powersync';

interface SesionContextoValor {
  sesion: Session | null;
  cargando: boolean;
  iniciarSesion: (email: string, password: string) => Promise<string | null>;
  cerrarSesion: () => Promise<void>;
}

const SesionContexto = createContext<SesionContextoValor | undefined>(undefined);

export function SesionProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Session | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSesion(data.session);
      setCargando(false);
      if (data.session) {
        conectarSync().catch((error: unknown) => console.error('No se pudo conectar el sync:', error));
      }
    });

    const { data: suscripcion } = supabase.auth.onAuthStateChange((evento, nuevaSesion) => {
      setSesion(nuevaSesion);
      if (evento === 'SIGNED_IN') {
        conectarSync().catch((error: unknown) => console.error('No se pudo conectar el sync:', error));
      } else if (evento === 'SIGNED_OUT') {
        // disconnect(), no disconnectAndClear(): en un POS el dispositivo se
        // comparte entre cajeros durante el turno — no hay que borrar datos
        // locales (incluida la cola de escrituras aún no subidas) solo
        // porque alguien cerró sesión.
        powersync.disconnect().catch((error: unknown) => console.error('No se pudo desconectar el sync:', error));
      }
    });

    return () => suscripcion.subscription.unsubscribe();
  }, []);

  async function iniciarSesion(email: string, password: string): Promise<string | null> {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? error.message : null;
  }

  async function cerrarSesion(): Promise<void> {
    await supabase.auth.signOut();
  }

  return (
    <SesionContexto.Provider value={{ sesion, cargando, iniciarSesion, cerrarSesion }}>
      {children}
    </SesionContexto.Provider>
  );
}

export function useSesion(): SesionContextoValor {
  const contexto = useContext(SesionContexto);
  if (!contexto) {
    throw new Error('useSesion debe usarse dentro de <SesionProvider>.');
  }
  return contexto;
}
