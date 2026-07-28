import { useQuery } from '@powersync/react';
import type { Tarea } from '../../dominio/entidades';
import { filaATarea, type FilaTarea } from '../../sync/mapeo';

export function useTareas(): { tareas: Tarea[]; cargando: boolean } {
  const { data, isLoading } = useQuery<FilaTarea>('SELECT * FROM tareas ORDER BY fecha');
  return { tareas: data.map(filaATarea), cargando: isLoading };
}
