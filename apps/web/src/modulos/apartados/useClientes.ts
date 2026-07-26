import { useQuery } from '@powersync/react';
import { filaACliente, type Cliente, type FilaCliente } from '../../sync/mapeo';

export function useClientes(): { clientes: Cliente[]; cargando: boolean } {
  const { data, isLoading } = useQuery<FilaCliente>('SELECT * FROM clientes ORDER BY nombre');
  return { clientes: data.map(filaACliente), cargando: isLoading };
}
