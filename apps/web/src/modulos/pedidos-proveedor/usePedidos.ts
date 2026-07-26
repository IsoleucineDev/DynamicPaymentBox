import { useQuery } from '@powersync/react';
import type { PedidoProveedor } from '../../dominio/entidades';
import { filaAPedido, type FilaPedido } from '../../sync/mapeo';

export function usePedidos(): { pedidos: PedidoProveedor[]; cargando: boolean } {
  const { data, isLoading } = useQuery<FilaPedido>('SELECT * FROM pedidos_proveedor ORDER BY fecha_estimada_llegada');
  return { pedidos: data.map(filaAPedido), cargando: isLoading };
}
