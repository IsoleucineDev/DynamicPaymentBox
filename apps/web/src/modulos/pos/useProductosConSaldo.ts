import { useQuery } from '@powersync/react';
import type { Producto, SaldoInventario } from '../../dominio/entidades';
import { calcularSaldos } from '../../dominio/saldos';
import { filaAMovimiento, filaAProducto, type FilaMovimiento, type FilaProducto } from '../../sync/mapeo';

export interface ProductoConSaldo {
  producto: Producto;
  saldo: SaldoInventario;
}

/** Catálogo + saldo de cada producto, calculado en el cliente a partir del
 * ledger local — funciona sin conexión porque todo sale de la SQLite de
 * PowerSync, no de un endpoint. */
export function useProductosConSaldo(): { productos: ProductoConSaldo[]; cargando: boolean } {
  const { data: filasProductos, isLoading: cargandoProductos } = useQuery<FilaProducto>(
    'SELECT * FROM productos WHERE activo = 1 ORDER BY nombre',
  );
  const { data: filasMovimientos, isLoading: cargandoMovimientos } = useQuery<FilaMovimiento>(
    'SELECT * FROM movimientos_inventario',
  );

  const saldos = calcularSaldos(filasMovimientos.map(filaAMovimiento));

  const productos: ProductoConSaldo[] = filasProductos.map((fila) => {
    const producto = filaAProducto(fila);
    return {
      producto,
      saldo: saldos.get(producto.sku) ?? {
        sku: producto.sku,
        stockDisponible: 0,
        enPedido: 0,
        apartado: 0,
      },
    };
  });

  return { productos, cargando: cargandoProductos || cargandoMovimientos };
}
