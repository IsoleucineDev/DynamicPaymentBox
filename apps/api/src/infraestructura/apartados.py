from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from src.dominio import Apartado, EstadoApartado


def _fila_a_apartado(fila) -> Apartado:
    return Apartado(
        id=fila["id"],
        sku=fila["sku"],
        cliente_id=fila["cliente_id"],
        cantidad=fila["cantidad"],
        anticipo_pagado=fila["anticipo_pagado"],
        monto_total=fila["monto_total"],
        fecha_limite=fila["fecha_limite"],
        estado=EstadoApartado(fila["estado"]),
    )


def crear_apartado(sesion: Session, apartado: Apartado) -> None:
    sesion.execute(
        text(
            """
            INSERT INTO apartados
                (id, sku, cliente_id, cantidad, anticipo_pagado, monto_total, fecha_limite, estado)
            VALUES
                (:id, :sku, :cliente_id, :cantidad, :anticipo_pagado, :monto_total, :fecha_limite, :estado)
            """
        ),
        {
            "id": apartado.id,
            "sku": apartado.sku,
            "cliente_id": apartado.cliente_id,
            "cantidad": apartado.cantidad,
            "anticipo_pagado": apartado.anticipo_pagado,
            "monto_total": apartado.monto_total,
            "fecha_limite": apartado.fecha_limite,
            "estado": apartado.estado.value,
        },
    )


def obtener_apartado(sesion: Session, apartado_id: UUID, *, bloquear: bool = False) -> Apartado | None:
    consulta = "SELECT * FROM apartados WHERE id = :id"
    if bloquear:
        consulta += " FOR UPDATE"
    fila = sesion.execute(text(consulta), {"id": apartado_id}).mappings().first()
    return _fila_a_apartado(fila) if fila else None


def actualizar_estado_apartado(sesion: Session, apartado_id: UUID, nuevo_estado: EstadoApartado) -> None:
    sesion.execute(
        text("UPDATE apartados SET estado = :estado WHERE id = :id"),
        {"estado": nuevo_estado.value, "id": apartado_id},
    )


def listar_apartados(sesion: Session, *, estado: EstadoApartado | None = None) -> list[Apartado]:
    consulta = "SELECT * FROM apartados"
    parametros = {}
    if estado is not None:
        consulta += " WHERE estado = :estado"
        parametros["estado"] = estado.value
    consulta += " ORDER BY fecha_limite"
    filas = sesion.execute(text(consulta), parametros).mappings().all()
    return [_fila_a_apartado(fila) for fila in filas]
