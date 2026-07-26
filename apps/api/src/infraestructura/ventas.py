from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from src.dominio import MetodoPago, Origen, Venta


def _fila_a_venta(fila) -> Venta:
    return Venta(
        id=fila["id"],
        metodo_pago=MetodoPago(fila["metodo_pago"]),
        monto_total=fila["monto_total"],
        usuario_id=fila["usuario_id"],
        origen=Origen(fila["origen"]),
        timestamp=fila["timestamp"],
    )


def crear_venta(sesion: Session, venta: Venta) -> None:
    sesion.execute(
        text(
            """
            INSERT INTO ventas (id, metodo_pago, monto_total, usuario_id, origen, "timestamp")
            VALUES (:id, :metodo_pago, :monto_total, :usuario_id, :origen, :timestamp)
            """
        ),
        {
            "id": venta.id,
            "metodo_pago": venta.metodo_pago.value,
            "monto_total": venta.monto_total,
            "usuario_id": venta.usuario_id,
            "origen": venta.origen.value,
            "timestamp": venta.timestamp,
        },
    )


def obtener_venta(sesion: Session, venta_id: UUID) -> Venta | None:
    fila = (
        sesion.execute(text('SELECT * FROM ventas WHERE id = :id'), {"id": venta_id}).mappings().first()
    )
    return _fila_a_venta(fila) if fila else None
