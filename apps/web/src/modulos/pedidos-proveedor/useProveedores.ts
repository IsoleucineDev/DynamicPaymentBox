import { useQuery } from '@powersync/react';
import { filaAProveedor, type FilaProveedor, type Proveedor } from '../../sync/mapeo';

export function useProveedores(): { proveedores: Proveedor[]; cargando: boolean } {
  const { data, isLoading } = useQuery<FilaProveedor>('SELECT * FROM proveedores ORDER BY nombre');
  return { proveedores: data.map(filaAProveedor), cargando: isLoading };
}
