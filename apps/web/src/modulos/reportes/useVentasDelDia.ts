import { useQuery } from '@powersync/react';
import type { MetodoPago, Venta } from '../../dominio/entidades';
import { filaAVenta, type FilaVenta } from '../../sync/mapeo';

export interface ResumenVentasDelDia {
  ventas: Venta[];
  total: number;
  porMetodoPago: Record<string, number>;
  cargando: boolean;
}

// Los timestamps se guardan en UTC (new Date().toISOString(), ver
// dominio/entidades.ts). Calcular el inicio del día en hora local con JS y
// convertirlo a ISO antes de comparar es lo que hace que "hoy" respete el
// huso horario de la tienda en vez de depender de cómo SQLite interprete
// 'now' — no usamos funciones de fecha de SQLite por eso.
function inicioDeHoyIso(): string {
  const inicio = new Date();
  inicio.setHours(0, 0, 0, 0);
  return inicio.toISOString();
}

export function useVentasDelDia(): ResumenVentasDelDia {
  const { data, isLoading } = useQuery<FilaVenta>(
    'SELECT * FROM ventas WHERE timestamp >= ? ORDER BY timestamp DESC',
    [inicioDeHoyIso()],
  );
  const ventas = data.map(filaAVenta);
  const total = ventas.reduce((suma, venta) => suma + venta.montoTotal, 0);
  const porMetodoPago = ventas.reduce<Record<string, number>>((acumulado, venta) => {
    acumulado[venta.metodoPago] = (acumulado[venta.metodoPago] ?? 0) + venta.montoTotal;
    return acumulado;
  }, {});

  return { ventas, total, porMetodoPago, cargando: isLoading };
}

export const ETIQUETA_METODO_PAGO: Record<MetodoPago, string> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  transferencia: 'Transferencia',
};
