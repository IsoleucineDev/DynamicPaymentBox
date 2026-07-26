# La máquina de estados de inventario (Stock / Pedido / Apartado) y las reglas
# de negocio puras viven aquí, sin dependencias de FastAPI ni de la base de
# datos, para poder probarlas de forma aislada (ver apps/api/tests/dominio).

from .entidades import (
    Apartado,
    EstadoApartado,
    EstadoPedido,
    MetodoPago,
    MovimientoInventario,
    Origen,
    PedidoProveedor,
    Producto,
    SaldoInventario,
    TipoMovimiento,
    Venta,
)
from .maquina_estados import (
    ErrorMaquinaEstados,
    ItemVenta,
    ajustar_inventario,
    cancelar_apartado,
    confirmar_llegada_pedido,
    crear_apartado,
    crear_pedido,
    crear_ticket_venta,
    liquidar_apartado,
    registrar_venta,
    vencer_apartado,
)
from .saldos import calcular_saldos, saldo_de

__all__ = [
    "Apartado",
    "ErrorMaquinaEstados",
    "EstadoApartado",
    "EstadoPedido",
    "ItemVenta",
    "MetodoPago",
    "MovimientoInventario",
    "Origen",
    "PedidoProveedor",
    "Producto",
    "SaldoInventario",
    "TipoMovimiento",
    "Venta",
    "ajustar_inventario",
    "calcular_saldos",
    "cancelar_apartado",
    "confirmar_llegada_pedido",
    "crear_apartado",
    "crear_pedido",
    "crear_ticket_venta",
    "liquidar_apartado",
    "registrar_venta",
    "saldo_de",
    "vencer_apartado",
]
