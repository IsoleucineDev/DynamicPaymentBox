// Las filas que devuelve PowerSync (SQLite local) usan las mismas columnas
// snake_case que Postgres (ver esquema.ts / sync-rules.yaml). Estas
// funciones las traducen a los tipos camelCase de src/dominio.

import type {
  Apartado,
  EstadoApartado,
  EstadoPedido,
  MetodoPago,
  MovimientoInventario,
  Origen,
  PedidoProveedor,
  Producto,
  RolUsuario,
  Tarea,
  TipoMovimiento,
  TipoTarea,
  Venta,
} from '../dominio/entidades';

export interface FilaProducto {
  sku: string;
  nombre: string;
  descripcion: string | null;
  categoria: string | null;
  precio: number;
  foto_url: string | null;
  stock_minimo: number;
  activo: number;
}

export function filaAProducto(fila: FilaProducto): Producto {
  return {
    sku: fila.sku,
    nombre: fila.nombre,
    descripcion: fila.descripcion,
    categoria: fila.categoria,
    precio: fila.precio,
    fotoUrl: fila.foto_url,
    stockMinimo: fila.stock_minimo,
    activo: fila.activo === 1,
  };
}

export interface FilaUsuario {
  id: string;
  nombre: string;
  rol: string;
  activo: number;
}

export interface UsuarioActual {
  id: string;
  nombre: string;
  rol: RolUsuario;
  activo: boolean;
}

export function filaAUsuario(fila: FilaUsuario): UsuarioActual {
  return {
    id: fila.id,
    nombre: fila.nombre,
    rol: fila.rol as RolUsuario,
    activo: fila.activo === 1,
  };
}

export interface FilaMovimiento {
  id: string;
  sku: string;
  tipo_movimiento: string;
  cantidad: number;
  timestamp: string;
  usuario_id: string;
  origen: string;
  referencia_id: string | null;
  venta_id: string | null;
  precio_unitario: number | null;
}

export function filaAMovimiento(fila: FilaMovimiento): MovimientoInventario {
  return {
    id: fila.id,
    sku: fila.sku,
    tipoMovimiento: fila.tipo_movimiento as TipoMovimiento,
    cantidad: fila.cantidad,
    usuarioId: fila.usuario_id,
    origen: fila.origen as Origen,
    timestamp: fila.timestamp,
    referenciaId: fila.referencia_id,
    ventaId: fila.venta_id,
    precioUnitario: fila.precio_unitario,
  };
}

export interface FilaVenta {
  id: string;
  metodo_pago: string;
  monto_total: number;
  usuario_id: string;
  origen: string;
  timestamp: string;
}

export function filaAVenta(fila: FilaVenta): Venta {
  return {
    id: fila.id,
    metodoPago: fila.metodo_pago as MetodoPago,
    montoTotal: fila.monto_total,
    usuarioId: fila.usuario_id,
    origen: fila.origen as Origen,
    timestamp: fila.timestamp,
  };
}

export interface FilaApartado {
  id: string;
  sku: string;
  cliente_id: string;
  cantidad: number;
  anticipo_pagado: number;
  monto_total: number;
  fecha_limite: string;
  estado: string;
}

export function filaAApartado(fila: FilaApartado): Apartado {
  return {
    id: fila.id,
    sku: fila.sku,
    clienteId: fila.cliente_id,
    cantidad: fila.cantidad,
    anticipoPagado: fila.anticipo_pagado,
    montoTotal: fila.monto_total,
    fechaLimite: fila.fecha_limite,
    estado: fila.estado as EstadoApartado,
  };
}

export interface FilaPedido {
  id: string;
  sku: string;
  proveedor_id: string;
  cantidad_esperada: number;
  fecha_estimada_llegada: string | null;
  estado: string;
  cantidad_recibida: number | null;
}

export function filaAPedido(fila: FilaPedido): PedidoProveedor {
  return {
    id: fila.id,
    sku: fila.sku,
    proveedorId: fila.proveedor_id,
    cantidadEsperada: fila.cantidad_esperada,
    fechaEstimadaLlegada: fila.fecha_estimada_llegada,
    estado: fila.estado as EstadoPedido,
    cantidadRecibida: fila.cantidad_recibida,
  };
}

export interface FilaCliente {
  id: string;
  nombre: string;
  telefono: string | null;
}

export interface Cliente {
  id: string;
  nombre: string;
  telefono: string | null;
}

export function filaACliente(fila: FilaCliente): Cliente {
  return { id: fila.id, nombre: fila.nombre, telefono: fila.telefono };
}

export interface FilaProveedor {
  id: string;
  nombre: string;
  contacto: string | null;
}

export interface Proveedor {
  id: string;
  nombre: string;
  contacto: string | null;
}

export function filaAProveedor(fila: FilaProveedor): Proveedor {
  return { id: fila.id, nombre: fila.nombre, contacto: fila.contacto };
}

export interface FilaTarea {
  id: string;
  tipo: string;
  descripcion: string;
  sku: string | null;
  pedido_id: string | null;
  asignado_a: string;
  asignado_por: string;
  fecha: string;
  completada: number;
  completada_en: string | null;
}

export function filaATarea(fila: FilaTarea): Tarea {
  return {
    id: fila.id,
    tipo: fila.tipo as TipoTarea,
    descripcion: fila.descripcion,
    sku: fila.sku,
    pedidoId: fila.pedido_id,
    asignadoA: fila.asignado_a,
    asignadoPor: fila.asignado_por,
    fecha: fila.fecha,
    completada: fila.completada === 1,
    completadaEn: fila.completada_en,
  };
}
