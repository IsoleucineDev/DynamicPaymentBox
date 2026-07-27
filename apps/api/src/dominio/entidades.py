from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from decimal import Decimal
from enum import Enum
from uuid import UUID, uuid4


class TipoMovimiento(str, Enum):
    COMPRA = "COMPRA"
    VENTA = "VENTA"
    RESERVA_APARTADO = "RESERVA_APARTADO"
    LIBERACION_APARTADO = "LIBERACION_APARTADO"
    AJUSTE = "AJUSTE"
    LLEGADA_PEDIDO = "LLEGADA_PEDIDO"


class Origen(str, Enum):
    LOCAL = "local"
    CLOUD = "cloud"


class EstadoApartado(str, Enum):
    ACTIVO = "activo"
    VENCIDO = "vencido"
    LIQUIDADO = "liquidado"
    CANCELADO = "cancelado"


class EstadoPedido(str, Enum):
    PENDIENTE = "pendiente"
    EN_TRANSITO = "en_transito"
    RECIBIDO = "recibido"
    CANCELADO = "cancelado"


class MetodoPago(str, Enum):
    EFECTIVO = "efectivo"
    TARJETA = "tarjeta"
    TRANSFERENCIA = "transferencia"


@dataclass(frozen=True)
class MovimientoInventario:
    """Evento inmutable del ledger de inventario. Solo se crea (append), nunca se modifica."""

    sku: str
    tipo_movimiento: TipoMovimiento
    cantidad: int
    usuario_id: UUID
    origen: Origen
    id: UUID = field(default_factory=uuid4)
    timestamp: datetime = field(default_factory=lambda: datetime.now(UTC))
    referencia_id: UUID | None = None
    # Solo se usan en movimientos VENTA que forman parte de un ticket de
    # mostrador (ver Venta más abajo). venta_id agrupa las líneas del mismo
    # ticket; no reutiliza referencia_id porque ese campo ya significa "el
    # apartado que se está liquidando" cuando aplica.
    venta_id: UUID | None = None
    precio_unitario: Decimal | None = None

    def __post_init__(self) -> None:
        if self.tipo_movimiento == TipoMovimiento.AJUSTE:
            if self.cantidad == 0:
                raise ValueError("La cantidad de un AJUSTE no puede ser cero.")
        elif self.cantidad <= 0:
            raise ValueError(
                f"La cantidad de un movimiento {self.tipo_movimiento.value} debe ser mayor a cero."
            )


@dataclass
class SaldoInventario:
    sku: str
    stock_disponible: int = 0
    en_pedido: int = 0
    apartado: int = 0


@dataclass(frozen=True)
class Producto:
    sku: str
    nombre: str
    precio: Decimal
    descripcion: str | None = None
    categoria: str | None = None
    foto_url: str | None = None
    stock_minimo: int = 0
    activo: bool = True


@dataclass(frozen=True)
class Apartado:
    id: UUID
    sku: str
    cliente_id: UUID
    cantidad: int
    anticipo_pagado: Decimal
    monto_total: Decimal
    fecha_limite: date
    estado: EstadoApartado = EstadoApartado.ACTIVO


@dataclass(frozen=True)
class PedidoProveedor:
    id: UUID
    sku: str
    proveedor_id: UUID
    cantidad_esperada: int
    fecha_estimada_llegada: date | None = None
    estado: EstadoPedido = EstadoPedido.PENDIENTE
    cantidad_recibida: int | None = None


@dataclass(frozen=True)
class Venta:
    """Encabezado del ticket de mostrador: agrupa uno o más movimientos VENTA
    (uno por artículo) para poder mostrar método de pago y total en el recibo."""

    id: UUID
    metodo_pago: MetodoPago
    monto_total: Decimal
    usuario_id: UUID
    origen: Origen
    timestamp: datetime = field(default_factory=lambda: datetime.now(UTC))
