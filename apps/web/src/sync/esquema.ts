// Esquema del cliente PowerSync: espejo de las tablas de
// packages/esquema-db/migraciones/versions/0001_esquema_inicial.py.
//
// PowerSync solo admite columnas text/integer/real y exige que cada fila
// tenga un identificador `id` (se agrega automáticamente, no se declara
// aquí). `productos` no tiene un `id` propio en Postgres — su PK es `sku` —
// así que el Sync Stream lo manda como `sku AS id` (ver
// infra/powersync/sync-rules.yaml); por eso `sku` también queda como columna
// normal, para poder filtrar por él sin depender del `id` interno.
//
// No hay vista de saldos aquí: `saldos_inventario` es una vista SQL que
// PowerSync no puede replicar (solo replica tablas). El saldo se calcula en
// el cliente con src/dominio/saldos.ts a partir de `movimientos_inventario`.

import { column, Schema, Table } from '@powersync/web';

const productos = new Table(
  {
    sku: column.text,
    nombre: column.text,
    descripcion: column.text,
    categoria: column.text,
    precio: column.real,
    foto_url: column.text,
    stock_minimo: column.integer,
    activo: column.integer,
  },
  { indexes: { sku: ['sku'] } },
);

const movimientos_inventario = new Table(
  {
    sku: column.text,
    tipo_movimiento: column.text,
    cantidad: column.integer,
    timestamp: column.text,
    usuario_id: column.text,
    origen: column.text,
    referencia_id: column.text,
    venta_id: column.text,
    precio_unitario: column.real,
  },
  { indexes: { sku: ['sku'], referencia_id: ['referencia_id'], venta_id: ['venta_id'] } },
);

// Encabezado del ticket de mostrador (método de pago, total) — las líneas
// son los movimientos VENTA de arriba que comparten este id vía venta_id.
const ventas = new Table({
  metodo_pago: column.text,
  monto_total: column.real,
  usuario_id: column.text,
  origen: column.text,
  timestamp: column.text,
});

const apartados = new Table(
  {
    sku: column.text,
    cliente_id: column.text,
    cantidad: column.integer,
    anticipo_pagado: column.real,
    monto_total: column.real,
    fecha_limite: column.text,
    estado: column.text,
  },
  { indexes: { sku: ['sku'], estado: ['estado'] } },
);

const pedidos_proveedor = new Table(
  {
    sku: column.text,
    proveedor_id: column.text,
    cantidad_esperada: column.integer,
    fecha_estimada_llegada: column.text,
    estado: column.text,
    cantidad_recibida: column.integer,
  },
  { indexes: { sku: ['sku'], estado: ['estado'] } },
);

const usuarios = new Table({
  nombre: column.text,
  rol: column.text,
  activo: column.integer,
});

const clientes = new Table({
  nombre: column.text,
  telefono: column.text,
});

const proveedores = new Table({
  nombre: column.text,
  contacto: column.text,
});

const tareas = new Table(
  {
    tipo: column.text,
    descripcion: column.text,
    sku: column.text,
    pedido_id: column.text,
    asignado_a: column.text,
    asignado_por: column.text,
    fecha: column.text,
    completada: column.integer,
    completada_en: column.text,
  },
  { indexes: { asignado_a: ['asignado_a', 'fecha'] } },
);

export const AppSchema = new Schema({
  productos,
  movimientos_inventario,
  ventas,
  apartados,
  pedidos_proveedor,
  usuarios,
  clientes,
  proveedores,
  tareas,
});

export type Database = (typeof AppSchema)['types'];
