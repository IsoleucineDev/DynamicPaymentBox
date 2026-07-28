// Escribe el resultado de crearTicketVenta (dominio puro, sin I/O) en la
// SQLite local. PowerSync detecta estos INSERT automáticamente (triggers
// que arma sobre las tablas de AppSchema) y los encola para que el conector
// los suba — no hace falta "avisarle" explícitamente.

import type { AbstractPowerSyncDatabase } from '@powersync/web';
import type {
  Apartado,
  EstadoApartado,
  EstadoPedido,
  MovimientoInventario,
  PedidoProveedor,
  Tarea,
  Venta,
} from '../dominio/entidades';
import type { Cliente, Proveedor } from './mapeo';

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

export async function escribirApartadoLocal(
  db: AbstractPowerSyncDatabase,
  apartado: Apartado,
  movimiento: MovimientoInventario,
): Promise<void> {
  await db.writeTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO apartados (id, sku, cliente_id, cantidad, anticipo_pagado, monto_total, fecha_limite, estado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        apartado.id,
        apartado.sku,
        apartado.clienteId,
        apartado.cantidad,
        apartado.anticipoPagado,
        apartado.montoTotal,
        apartado.fechaLimite,
        apartado.estado,
      ],
    );
    await tx.execute(
      `INSERT INTO movimientos_inventario
         (id, sku, tipo_movimiento, cantidad, timestamp, usuario_id, origen, referencia_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        movimiento.id,
        movimiento.sku,
        movimiento.tipoMovimiento,
        movimiento.cantidad,
        movimiento.timestamp,
        movimiento.usuarioId,
        movimiento.origen,
        movimiento.referenciaId,
      ],
    );
  });
}

// Liquidar/cancelar no escriben un movimiento local: el servidor genera el
// suyo propio al procesar la transición, y un PATCH de PowerSync solo puede
// llevar las columnas que cambiaron (no un movimiento_id para des-duplicar
// contra ese movimiento del servidor) — ver README, límites conocidos de la
// Fase 6.
export async function actualizarEstadoApartadoLocal(
  db: AbstractPowerSyncDatabase,
  apartadoId: string,
  nuevoEstado: EstadoApartado,
): Promise<void> {
  await db.execute('UPDATE apartados SET estado = ? WHERE id = ?', [nuevoEstado, apartadoId]);
}

export async function escribirPedidoLocal(
  db: AbstractPowerSyncDatabase,
  pedido: PedidoProveedor,
  movimiento: MovimientoInventario,
): Promise<void> {
  await db.writeTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO pedidos_proveedor
         (id, sku, proveedor_id, cantidad_esperada, fecha_estimada_llegada, estado)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        pedido.id,
        pedido.sku,
        pedido.proveedorId,
        pedido.cantidadEsperada,
        pedido.fechaEstimadaLlegada,
        pedido.estado,
      ],
    );
    await tx.execute(
      `INSERT INTO movimientos_inventario
         (id, sku, tipo_movimiento, cantidad, timestamp, usuario_id, origen, referencia_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        movimiento.id,
        movimiento.sku,
        movimiento.tipoMovimiento,
        movimiento.cantidad,
        movimiento.timestamp,
        movimiento.usuarioId,
        movimiento.origen,
        movimiento.referenciaId,
      ],
    );
  });
}

export async function confirmarLlegadaPedidoLocal(
  db: AbstractPowerSyncDatabase,
  pedidoId: string,
  cantidadRecibida: number,
  nuevoEstado: EstadoPedido = 'recibido',
): Promise<void> {
  // cantidad_recibida viaja en la misma fila que estado para que el PATCH
  // que arma PowerSync la incluya — sin esto se pierde en silencio, mismo
  // motivo que ya se documentó para movimiento_id en la Fase 6.
  await db.execute('UPDATE pedidos_proveedor SET estado = ?, cantidad_recibida = ? WHERE id = ?', [
    nuevoEstado,
    cantidadRecibida,
    pedidoId,
  ]);
}

export async function crearClienteLocal(db: AbstractPowerSyncDatabase, cliente: Cliente): Promise<void> {
  await db.execute('INSERT INTO clientes (id, nombre, telefono) VALUES (?, ?, ?)', [
    cliente.id,
    cliente.nombre,
    cliente.telefono,
  ]);
}

export async function crearProveedorLocal(
  db: AbstractPowerSyncDatabase,
  proveedor: Proveedor,
): Promise<void> {
  await db.execute('INSERT INTO proveedores (id, nombre, contacto) VALUES (?, ?, ?)', [
    proveedor.id,
    proveedor.nombre,
    proveedor.contacto,
  ]);
}

export async function crearTareaLocal(db: AbstractPowerSyncDatabase, tarea: Tarea): Promise<void> {
  await db.execute(
    `INSERT INTO tareas (id, tipo, descripcion, sku, pedido_id, asignado_a, asignado_por, fecha, completada)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      tarea.id,
      tarea.tipo,
      tarea.descripcion,
      tarea.sku,
      tarea.pedidoId,
      tarea.asignadoA,
      tarea.asignadoPor,
      tarea.fecha,
      tarea.completada ? 1 : 0,
    ],
  );
}

export async function completarTareaLocal(db: AbstractPowerSyncDatabase, tareaId: string): Promise<void> {
  await db.execute('UPDATE tareas SET completada = 1, completada_en = ? WHERE id = ?', [
    new Date().toISOString(),
    tareaId,
  ]);
}
