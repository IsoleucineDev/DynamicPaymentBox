// Espejo de apps/api/src/dominio/maquina_estados.py. Corre contra la SQLite
// local (vía PowerSync) para dar feedback instantáneo sin conexión — el
// backend vuelve a validar todo con el estado real al recibir la escritura
// (ver src/sync/conector.ts), así que esto es una copia de la validación,
// no la única fuente de verdad.

import type {
  Apartado,
  EstadoApartado,
  MetodoPago,
  MovimientoInventario,
  Origen,
  PedidoProveedor,
  Venta,
} from './entidades';
import { nuevoMovimiento } from './entidades';
import { saldoDe } from './saldos';

export const PORCENTAJE_ANTICIPO_MINIMO = 0.3;
export const DIAS_VIGENCIA_APARTADO_DEFAULT = 15;

export class ErrorMaquinaEstados extends Error {}

export function registrarVenta(
  movimientos: MovimientoInventario[],
  params: { sku: string; cantidad: number; usuarioId: string; origen: Origen; movimientoId?: string },
): MovimientoInventario {
  const { sku, cantidad, usuarioId, origen, movimientoId } = params;
  if (cantidad <= 0) {
    throw new ErrorMaquinaEstados('La cantidad de una venta debe ser mayor a cero.');
  }
  const saldo = saldoDe(movimientos, sku);
  if (saldo.stockDisponible < cantidad) {
    throw new ErrorMaquinaEstados(
      `Stock insuficiente para ${sku}: disponible ${saldo.stockDisponible}, se pidieron ${cantidad}.`,
    );
  }
  return nuevoMovimiento({ sku, tipoMovimiento: 'VENTA', cantidad, usuarioId, origen, id: movimientoId });
}

export interface ItemVenta {
  sku: string;
  cantidad: number;
  precioUnitario: number;
  movimientoId?: string;
}

/**
 * Venta de mostrador con uno o más artículos: un ticket (`Venta`) más un
 * movimiento VENTA por artículo, todos referenciando el mismo ventaId.
 *
 * `movimientosPorSku` debe traer, para cada sku que aparezca en `items`, el
 * ledger local de ese sku. Se acumulan los movimientos ya creados dentro del
 * propio ticket antes de validar el siguiente artículo — si no, dos líneas
 * del mismo sku en el carrito podrían "ver" el mismo saldo desactualizado y
 * permitir vender de más.
 */
export function crearTicketVenta(
  movimientosPorSku: Record<string, MovimientoInventario[]>,
  params: {
    items: ItemVenta[];
    metodoPago: MetodoPago;
    usuarioId: string;
    origen: Origen;
    ventaId?: string;
  },
): [Venta, MovimientoInventario[]] {
  const { items, metodoPago, usuarioId, origen } = params;
  if (items.length === 0) {
    throw new ErrorMaquinaEstados('Una venta debe tener al menos un artículo.');
  }

  const ventaId = params.ventaId ?? crypto.randomUUID();
  const movimientosAcumulados: Record<string, MovimientoInventario[]> = {};
  for (const [sku, movimientos] of Object.entries(movimientosPorSku)) {
    movimientosAcumulados[sku] = [...movimientos];
  }

  const movimientosNuevos: MovimientoInventario[] = [];
  let montoTotal = 0;

  for (const item of items) {
    const ledgerSku = (movimientosAcumulados[item.sku] ??= []);
    const movimiento = registrarVenta(ledgerSku, {
      sku: item.sku,
      cantidad: item.cantidad,
      usuarioId,
      origen,
      movimientoId: item.movimientoId,
    });
    const movimientoConTicket: MovimientoInventario = {
      ...movimiento,
      ventaId,
      precioUnitario: item.precioUnitario,
    };
    ledgerSku.push(movimientoConTicket);
    movimientosNuevos.push(movimientoConTicket);
    montoTotal += item.precioUnitario * item.cantidad;
  }

  const venta: Venta = {
    id: ventaId,
    metodoPago,
    montoTotal,
    usuarioId,
    origen,
    timestamp: new Date().toISOString(),
  };
  return [venta, movimientosNuevos];
}

export function ajustarInventario(
  movimientos: MovimientoInventario[],
  params: { sku: string; cantidad: number; usuarioId: string; origen: Origen },
): MovimientoInventario {
  const { sku, cantidad, usuarioId, origen } = params;
  if (cantidad === 0) {
    throw new ErrorMaquinaEstados('La cantidad de un ajuste no puede ser cero.');
  }
  const saldo = saldoDe(movimientos, sku);
  if (saldo.stockDisponible + cantidad < 0) {
    throw new ErrorMaquinaEstados(
      `El ajuste dejaría el stock de ${sku} en negativo (disponible ${saldo.stockDisponible}, ajuste ${cantidad}).`,
    );
  }
  return nuevoMovimiento({ sku, tipoMovimiento: 'AJUSTE', cantidad, usuarioId, origen });
}

export function crearPedido(params: {
  sku: string;
  proveedorId: string;
  cantidadEsperada: number;
  usuarioId: string;
  origen: Origen;
  fechaEstimadaLlegada?: string | null;
  pedidoId?: string;
  movimientoId?: string;
}): [MovimientoInventario, PedidoProveedor] {
  const { sku, proveedorId, cantidadEsperada, usuarioId, origen, fechaEstimadaLlegada = null } = params;
  if (cantidadEsperada <= 0) {
    throw new ErrorMaquinaEstados('La cantidad esperada de un pedido debe ser mayor a cero.');
  }
  const pedido: PedidoProveedor = {
    id: params.pedidoId ?? crypto.randomUUID(),
    sku,
    proveedorId,
    cantidadEsperada,
    fechaEstimadaLlegada,
    estado: 'pendiente',
    cantidadRecibida: null,
  };
  const movimiento = nuevoMovimiento({
    id: params.movimientoId,
    sku,
    tipoMovimiento: 'COMPRA',
    cantidad: cantidadEsperada,
    usuarioId,
    origen,
    referenciaId: pedido.id,
  });
  return [movimiento, pedido];
}

export function confirmarLlegadaPedido(
  movimientos: MovimientoInventario[],
  pedido: PedidoProveedor,
  params: { usuarioId: string; origen: Origen; cantidadRecibida?: number | null },
): [MovimientoInventario, PedidoProveedor] {
  const { usuarioId, origen, cantidadRecibida = null } = params;
  if (pedido.estado !== 'pendiente' && pedido.estado !== 'en_transito') {
    throw new ErrorMaquinaEstados(
      `No se puede confirmar la llegada de un pedido en estado '${pedido.estado}'.`,
    );
  }
  const cantidad = cantidadRecibida ?? pedido.cantidadEsperada;
  if (cantidad <= 0) {
    throw new ErrorMaquinaEstados('La cantidad recibida debe ser mayor a cero.');
  }
  const saldo = saldoDe(movimientos, pedido.sku);
  if (saldo.enPedido < cantidad) {
    throw new ErrorMaquinaEstados(
      `El pedido ${pedido.id} no tiene ${cantidad} unidades en tránsito para ${pedido.sku} (en pedido: ${saldo.enPedido}).`,
    );
  }
  const movimiento = nuevoMovimiento({
    sku: pedido.sku,
    tipoMovimiento: 'LLEGADA_PEDIDO',
    cantidad,
    usuarioId,
    origen,
    referenciaId: pedido.id,
  });
  const pedidoActualizado: PedidoProveedor = { ...pedido, estado: 'recibido', cantidadRecibida: cantidad };
  return [movimiento, pedidoActualizado];
}

function isoFechaHoy(): string {
  return new Date().toISOString().slice(0, 10);
}

function sumarDias(fechaIso: string, dias: number): string {
  const fecha = new Date(`${fechaIso}T00:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
}

export function crearApartado(
  movimientos: MovimientoInventario[],
  params: {
    sku: string;
    clienteId: string;
    cantidad: number;
    anticipoPagado: number;
    montoTotal: number;
    usuarioId: string;
    origen: Origen;
    fechaActual?: string;
    fechaLimite?: string | null;
    apartadoId?: string;
    movimientoId?: string;
  },
): [MovimientoInventario, Apartado] {
  const { sku, clienteId, cantidad, anticipoPagado, montoTotal, usuarioId, origen } = params;

  if (cantidad <= 0) {
    throw new ErrorMaquinaEstados('La cantidad de un apartado debe ser mayor a cero.');
  }
  if (montoTotal <= 0) {
    throw new ErrorMaquinaEstados('El monto total de un apartado debe ser mayor a cero.');
  }

  const anticipoMinimo = montoTotal * PORCENTAJE_ANTICIPO_MINIMO;
  if (anticipoPagado < anticipoMinimo) {
    throw new ErrorMaquinaEstados(
      `El anticipo (${anticipoPagado}) es menor al mínimo requerido ` +
        `(${anticipoMinimo}, ${PORCENTAJE_ANTICIPO_MINIMO * 100}% del total).`,
    );
  }

  const saldo = saldoDe(movimientos, sku);
  if (saldo.stockDisponible < cantidad) {
    throw new ErrorMaquinaEstados(
      `Stock insuficiente para apartar ${sku}: disponible ${saldo.stockDisponible}, se pidieron ${cantidad}.`,
    );
  }

  const fechaActual = params.fechaActual ?? isoFechaHoy();
  const fechaLimite = params.fechaLimite ?? sumarDias(fechaActual, DIAS_VIGENCIA_APARTADO_DEFAULT);
  if (fechaLimite <= fechaActual) {
    throw new ErrorMaquinaEstados('La fecha límite de un apartado debe ser posterior a hoy.');
  }

  const apartado: Apartado = {
    id: params.apartadoId ?? crypto.randomUUID(),
    sku,
    clienteId,
    cantidad,
    anticipoPagado,
    montoTotal,
    fechaLimite,
    estado: 'activo',
  };
  const movimiento = nuevoMovimiento({
    id: params.movimientoId,
    sku,
    tipoMovimiento: 'RESERVA_APARTADO',
    cantidad,
    usuarioId,
    origen,
    referenciaId: apartado.id,
  });
  return [movimiento, apartado];
}

export function liquidarApartado(
  apartado: Apartado,
  params: { usuarioId: string; origen: Origen },
): [MovimientoInventario, Apartado] {
  if (apartado.estado !== 'activo') {
    throw new ErrorMaquinaEstados(
      `Solo se puede liquidar un apartado activo (estado actual: '${apartado.estado}').`,
    );
  }
  const movimiento = nuevoMovimiento({
    sku: apartado.sku,
    tipoMovimiento: 'VENTA',
    cantidad: apartado.cantidad,
    usuarioId: params.usuarioId,
    origen: params.origen,
    referenciaId: apartado.id,
  });
  return [movimiento, { ...apartado, estado: 'liquidado' }];
}

function liberarApartado(
  apartado: Apartado,
  params: { usuarioId: string; origen: Origen; nuevoEstado: EstadoApartado },
): [MovimientoInventario, Apartado] {
  if (apartado.estado !== 'activo') {
    throw new ErrorMaquinaEstados(
      `Solo se puede liberar un apartado activo (estado actual: '${apartado.estado}').`,
    );
  }
  const movimiento = nuevoMovimiento({
    sku: apartado.sku,
    tipoMovimiento: 'LIBERACION_APARTADO',
    cantidad: apartado.cantidad,
    usuarioId: params.usuarioId,
    origen: params.origen,
    referenciaId: apartado.id,
  });
  return [movimiento, { ...apartado, estado: params.nuevoEstado }];
}

export function cancelarApartado(
  apartado: Apartado,
  params: { usuarioId: string; origen: Origen },
): [MovimientoInventario, Apartado] {
  return liberarApartado(apartado, { ...params, nuevoEstado: 'cancelado' });
}

export function vencerApartado(
  apartado: Apartado,
  params: { usuarioId: string; origen: Origen },
): [MovimientoInventario, Apartado] {
  return liberarApartado(apartado, { ...params, nuevoEstado: 'vencido' });
}
