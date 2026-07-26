// Escribe el resultado de crearTicketVenta (dominio puro, sin I/O) en la
// SQLite local. PowerSync detecta estos INSERT automáticamente (triggers
// que arma sobre las tablas de AppSchema) y los encola para que el conector
// los suba — no hace falta "avisarle" explícitamente.

import type { AbstractPowerSyncDatabase } from '@powersync/web';
import type { MovimientoInventario, Venta } from '../dominio/entidades';

export async function escribirVentaLocal(
  db: AbstractPowerSyncDatabase,
  venta: Venta,
  movimientos: MovimientoInventario[],
): Promise<void> {
  await db.writeTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO ventas (id, metodo_pago, monto_total, usuario_id, origen, timestamp)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [venta.id, venta.metodoPago, venta.montoTotal, venta.usuarioId, venta.origen, venta.timestamp],
    );

    for (const movimiento of movimientos) {
      await tx.execute(
        `INSERT INTO movimientos_inventario
           (id, sku, tipo_movimiento, cantidad, timestamp, usuario_id, origen,
            referencia_id, venta_id, precio_unitario)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          movimiento.id,
          movimiento.sku,
          movimiento.tipoMovimiento,
          movimiento.cantidad,
          movimiento.timestamp,
          movimiento.usuarioId,
          movimiento.origen,
          movimiento.referenciaId,
          movimiento.ventaId ?? null,
          movimiento.precioUnitario ?? null,
        ],
      );
    }
  });
}
