// Espejo de apps/api/src/dominio/entidades.py — mismos tipos y misma validación
// básica, para poder crear y validar movimientos localmente en la SQLite del
// navegador antes de que PowerSync los suba al backend.

export type TipoMovimiento =
  | 'COMPRA'
  | 'VENTA'
  | 'RESERVA_APARTADO'
  | 'LIBERACION_APARTADO'
  | 'AJUSTE'
  | 'LLEGADA_PEDIDO';

export type Origen = 'local' | 'cloud';

export type EstadoApartado = 'activo' | 'vencido' | 'liquidado' | 'cancelado';

export type EstadoPedido = 'pendiente' | 'en_transito' | 'recibido' | 'cancelado';

export type MetodoPago = 'efectivo' | 'tarjeta' | 'transferencia';

export type RolUsuario = 'cajero' | 'jefa';

export type TipoTarea = 'operativa' | 'inventario';

export interface Tarea {
  readonly id: string;
  readonly tipo: TipoTarea;
  readonly descripcion: string;
  readonly sku: string | null;
  readonly pedidoId: string | null;
  readonly asignadoA: string;
  readonly asignadoPor: string;
  readonly fecha: string;
  readonly completada: boolean;
  readonly completadaEn: string | null;
}

export interface MovimientoInventario {
  readonly id: string;
  readonly sku: string;
  readonly tipoMovimiento: TipoMovimiento;
  readonly cantidad: number;
  readonly usuarioId: string;
  readonly origen: Origen;
  readonly timestamp: string;
  readonly referenciaId: string | null;
  // Solo se usan en movimientos VENTA que forman parte de un ticket de
  // mostrador (ver Venta más abajo). ventaId agrupa las líneas del mismo
  // ticket; no reutiliza referenciaId porque ese campo ya significa "el
  // apartado que se está liquidando" cuando aplica.
  readonly ventaId?: string | null;
  readonly precioUnitario?: number | null;
}

export interface Venta {
  readonly id: string;
  readonly metodoPago: MetodoPago;
  readonly montoTotal: number;
  readonly usuarioId: string;
  readonly origen: Origen;
  readonly timestamp: string;
}

export interface SaldoInventario {
  sku: string;
  stockDisponible: number;
  enPedido: number;
  apartado: number;
}

export interface Producto {
  sku: string;
  nombre: string;
  precio: number;
  descripcion: string | null;
  categoria: string | null;
  fotoUrl: string | null;
  stockMinimo: number;
  activo: boolean;
}

export interface Apartado {
  readonly id: string;
  readonly sku: string;
  readonly clienteId: string;
  readonly cantidad: number;
  readonly anticipoPagado: number;
  readonly montoTotal: number;
  readonly fechaLimite: string;
  readonly estado: EstadoApartado;
}

export interface PedidoProveedor {
  readonly id: string;
  readonly sku: string;
  readonly proveedorId: string;
  readonly cantidadEsperada: number;
  readonly fechaEstimadaLlegada: string | null;
  readonly estado: EstadoPedido;
  readonly cantidadRecibida: number | null;
}

export function nuevoMovimiento(params: {
  sku: string;
  tipoMovimiento: TipoMovimiento;
  cantidad: number;
  usuarioId: string;
  origen: Origen;
  referenciaId?: string | null;
  ventaId?: string | null;
  precioUnitario?: number | null;
  id?: string;
  timestamp?: string;
}): MovimientoInventario {
  const {
    sku,
    tipoMovimiento,
    cantidad,
    usuarioId,
    origen,
    referenciaId = null,
    ventaId = null,
    precioUnitario = null,
  } = params;

  if (tipoMovimiento === 'AJUSTE') {
    if (cantidad === 0) {
      throw new Error('La cantidad de un AJUSTE no puede ser cero.');
    }
  } else if (cantidad <= 0) {
    throw new Error(`La cantidad de un movimiento ${tipoMovimiento} debe ser mayor a cero.`);
  }

  return {
    id: params.id ?? crypto.randomUUID(),
    sku,
    tipoMovimiento,
    cantidad,
    usuarioId,
    origen,
    timestamp: params.timestamp ?? new Date().toISOString(),
    referenciaId,
    ventaId,
    precioUnitario,
  };
}
