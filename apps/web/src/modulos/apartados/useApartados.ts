import { useQuery } from '@powersync/react';
import type { Apartado } from '../../dominio/entidades';
import { filaAApartado, type FilaApartado } from '../../sync/mapeo';

export function useApartados(): { apartados: Apartado[]; cargando: boolean } {
  const { data, isLoading } = useQuery<FilaApartado>('SELECT * FROM apartados ORDER BY fecha_limite');
  return { apartados: data.map(filaAApartado), cargando: isLoading };
}
