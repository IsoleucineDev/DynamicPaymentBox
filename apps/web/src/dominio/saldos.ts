// Réplica en TypeScript, celda por celda, de apps/api/src/dominio/saldos.py
// (que a su vez replica la vista SQL saldos_inventario). Existen tres copias
// de esta lógica a propósito: la vista para lecturas rápidas en Postgres, la
// versión Python para validar en el backend, y esta para calcular saldos
// offline contra la SQLite local del navegador. Si se agrega un tipo de
// movimiento nuevo hay que actualizar las tres.

import type { MovimientoInventario, SaldoInventario } from './entidades';

export function calcularSaldos(movimientos: MovimientoInventario[]): Map<string, SaldoInventario> {
  const saldos = new Map<string, SaldoInventario>();

  const obtener = (sku: string): SaldoInventario => {
    let saldo = saldos.get(sku);
    if (!saldo) {
      saldo = { sku, stockDisponible: 0, enPedido: 0, apartado: 0 };
      saldos.set(sku, saldo);
    }
    return saldo;
  };

  for (const movimiento of movimientos) {
    const saldo = obtener(movimiento.sku);

    switch (movimiento.tipoMovimiento) {
      case 'LLEGADA_PEDIDO':
        saldo.stockDisponible += movimiento.cantidad;
        saldo.enPedido -= movimiento.cantidad;
        break;
      case 'LIBERACION_APARTADO':
        saldo.stockDisponible += movimiento.cantidad;
        saldo.apartado -= movimiento.cantidad;
        break;
      case 'AJUSTE':
        saldo.stockDisponible += movimiento.cantidad;
        break;
      case 'VENTA':
        if (movimiento.referenciaId !== null) {
          saldo.apartado -= movimiento.cantidad;
        } else {
          saldo.stockDisponible -= movimiento.cantidad;
        }
        break;
      case 'RESERVA_APARTADO':
        saldo.stockDisponible -= movimiento.cantidad;
        saldo.apartado += movimiento.cantidad;
        break;
      case 'COMPRA':
        saldo.enPedido += movimiento.cantidad;
        break;
    }
  }

  return saldos;
}

export function saldoDe(movimientos: MovimientoInventario[], sku: string): SaldoInventario {
  return calcularSaldos(movimientos).get(sku) ?? { sku, stockDisponible: 0, enPedido: 0, apartado: 0 };
}
