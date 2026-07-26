// Las filas que devuelve PowerSync (SQLite local) usan las mismas columnas
// snake_case que Postgres (ver esquema.ts / sync-rules.yaml). Estas
// funciones las traducen a los tipos camelCase de src/dominio.

import type { MovimientoInventario, Origen, Producto, RolUsuario, TipoMovimiento } from '../dominio/entidades';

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
