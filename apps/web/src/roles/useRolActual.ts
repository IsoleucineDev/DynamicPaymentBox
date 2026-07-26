import { useQuery } from '@powersync/react';
import { filaAUsuario, type FilaUsuario } from '../sync/mapeo';

/** Rol del usuario logueado, leído de la tabla local `usuarios` (replicada
 * por PowerSync) — mismo patrón que useProductosConSaldo.ts. */
export function useRolActual(usuarioId: string) {
  const { data, isLoading } = useQuery<FilaUsuario>(
    'SELECT id, nombre, rol, activo FROM usuarios WHERE id = ?',
    [usuarioId],
  );

  return { usuario: data[0] ? filaAUsuario(data[0]) : null, cargando: isLoading };
}
