import { useQuery } from '@powersync/react';
import { filaAUsuario, type FilaUsuario, type UsuarioActual } from '../../sync/mapeo';

/** Usuarios activos, para el picker de "asignar a" — mismo mapeo que ya
 * usa useRolActual, solo que sin filtrar por id. */
export function useUsuarios(): { usuarios: UsuarioActual[]; cargando: boolean } {
  const { data, isLoading } = useQuery<FilaUsuario>(
    'SELECT id, nombre, rol, activo FROM usuarios WHERE activo = 1 ORDER BY nombre',
  );
  return { usuarios: data.map(filaAUsuario), cargando: isLoading };
}
