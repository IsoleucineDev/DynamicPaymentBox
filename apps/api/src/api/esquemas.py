from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from src.dominio import EstadoApartado, EstadoPedido, TipoMovimiento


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


class VentaCrear(BaseModel):
    sku: str
    cantidad: int


class AjusteCrear(BaseModel):
    sku: str
    cantidad: int


class PedidoCrear(BaseModel):
    sku: str
    proveedor_id: UUID
    cantidad_esperada: int
    fecha_estimada_llegada: date | None = None


class PedidoRespuesta(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    sku: str
    proveedor_id: UUID
    cantidad_esperada: int
    fecha_estimada_llegada: date | None
    estado: EstadoPedido


class ConfirmarLlegadaCrear(BaseModel):
    cantidad_recibida: int | None = None


class ApartadoCrear(BaseModel):
    sku: str
    cliente_id: UUID
    cantidad: int
    anticipo_pagado: Decimal
    monto_total: Decimal
    fecha_limite: date | None = None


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
