import { PowerSyncDatabase } from '@powersync/web';
import { AppSchema } from './esquema';
import { Conector } from './conector';
import { obtenerCredenciales } from './supabase';

export const powersync = new PowerSyncDatabase({
  schema: AppSchema,
  database: { dbFilename: 'sistema-cobro.db' },
});

const powersyncUrl = import.meta.env.VITE_POWERSYNC_URL ?? '';

// No conecta si falta la URL (ej. en tests o antes de configurar la cuenta
// de PowerSync) — la app sigue funcionando, solo no sincroniza.
export async function conectarSync(): Promise<void> {
  if (!powersyncUrl) {
    console.warn('VITE_POWERSYNC_URL no está configurada — la PWA no sincroniza.');
    return;
  }
  await powersync.connect(new Conector(powersyncUrl, obtenerCredenciales));
}
