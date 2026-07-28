from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from src.dominio import EstadoApartado, EstadoPedido, MetodoPago, TipoMovimiento


class SaldoRespuesta(BaseModel):
    stock_disponible: int
    en_pedido: int
    apartado: int


class ProductoCrear(BaseModel):
    sku: str
    nombre: str
    precio: Decimal
    descripcion: str | None = None
    categoria: str | None = None
    foto_url: str | None = None
    stock_minimo: int = 0


class ProductoRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    sku: str
    nombre: str
    precio: Decimal
    descripcion: str | None
    categoria: str | None
    foto_url: str | None
    stock_minimo: int
    activo: bool
    saldo: SaldoRespuesta


class MovimientoRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    sku: str
    tipo_movimiento: TipoMovimiento
    cantidad: int
    timestamp: datetime
    referencia_id: UUID | None
    venta_id: UUID | None = None
    precio_unitario: Decimal | None = None


class ItemVentaCrear(BaseModel):
    sku: str
    cantidad: int
    precio_unitario: Decimal
    # Id que ya generó el cliente offline para este movimiento (opcional),
    # mismo motivo que Venta.id.
    movimiento_id: UUID | None = None


class VentaCrear(BaseModel):
    items: list[ItemVentaCrear]
    metodo_pago: MetodoPago
    # Id que ya generó el cliente offline para el ticket (opcional). Si no se
    # manda, el backend genera uno — pero entonces un cliente que lo haya
    # escrito primero en su SQLite local terminaría con una fila duplicada al
    # bajar la versión sincronizada. Ver src/sync/conector.ts.
    id: UUID | None = None


class VentaRespuesta(BaseModel):
    id: UUID
    metodo_pago: MetodoPago
    monto_total: Decimal
    timestamp: datetime
    items: list[MovimientoRespuesta]


class AjusteCrear(BaseModel):
    sku: str
    cantidad: int
    movimiento_id: UUID | None = None


class PedidoCrear(BaseModel):
    sku: str
    proveedor_id: UUID
    cantidad_esperada: int
    fecha_estimada_llegada: date | None = None
    id: UUID | None = None
    movimiento_id: UUID | None = None


class PedidoRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    sku: str
    proveedor_id: UUID
    cantidad_esperada: int
    fecha_estimada_llegada: date | None
    estado: EstadoPedido
    cantidad_recibida: int | None = None


class ConfirmarLlegadaCrear(BaseModel):
    cantidad_recibida: int | None = None
    movimiento_id: UUID | None = None


class ApartadoCrear(BaseModel):
    sku: str
    cliente_id: UUID
    cantidad: int
    anticipo_pagado: Decimal
    monto_total: Decimal
    fecha_limite: date | None = None
    id: UUID | None = None
    movimiento_id: UUID | None = None


class OperacionApartadoCrear(BaseModel):
    """Body opcional para liquidar/cancelar/vencer: solo trae el id del
    movimiento si lo generó un cliente offline."""

    movimiento_id: UUID | None = None


class ConflictoCrear(BaseModel):
    tabla: str
    operacion: str
    datos: dict | None = None
    motivo: str


class ConflictoRespuesta(BaseModel):
    id: UUID
    tabla: str
    operacion: str
    datos: dict | None
    motivo: str
    usuario_id: UUID | None
    resuelto: bool
    creado_en: datetime
    resuelto_en: datetime | None


class ApartadoRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    sku: str
    cliente_id: UUID
    cantidad: int
    anticipo_pagado: Decimal
    monto_total: Decimal
    fecha_limite: date
    estado: EstadoApartado


class ClienteCrear(BaseModel):
    nombre: str
    telefono: str | None = None
    id: UUID | None = None


class ClienteRespuesta(BaseModel):
    id: UUID
    nombre: str
    telefono: str | None


class ProveedorCrear(BaseModel):
    nombre: str
    contacto: str | None = None
    id: UUID | None = None


class ProveedorRespuesta(BaseModel):
    id: UUID
    nombre: str
    contacto: str | None


class TareaCrear(BaseModel):
    tipo: Literal["operativa", "inventario"]
    descripcion: str
    sku: str | None = None
    pedido_id: UUID | None = None
    asignado_a: UUID
    fecha: date
    id: UUID | None = None


class TareaRespuesta(BaseModel):
    id: UUID
    tipo: str
    descripcion: str
    sku: str | None
    pedido_id: UUID | None
    asignado_a: UUID
    asignado_por: UUID
    fecha: date
    completada: bool
    completada_en: datetime | None
