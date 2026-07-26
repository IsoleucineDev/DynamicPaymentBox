import json
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session


def registrar_conflicto(
    sesion: Session,
    *,
    tabla: str,
    operacion: str,
    datos: dict | None,
    motivo: str,
    usuario_id: UUID | None,
) -> dict:
    fila = (
        sesion.execute(
            text(
                """
                INSERT INTO conflictos_pendientes (tabla, operacion, datos, motivo, usuario_id)
                VALUES (:tabla, :operacion, CAST(:datos AS JSONB), :motivo, :usuario_id)
                RETURNING *
                """
            ),
            {
                "tabla": tabla,
                "operacion": operacion,
                "datos": json.dumps(datos) if datos is not None else None,
                "motivo": motivo,
                "usuario_id": usuario_id,
            },
        )
        .mappings()
        .one()
    )
    return dict(fila)


def listar_conflictos(sesion: Session, *, solo_pendientes: bool = True) -> list[dict]:
    consulta = "SELECT * FROM conflictos_pendientes"
    if solo_pendientes:
        consulta += " WHERE resuelto = false"
    consulta += " ORDER BY creado_en"
    filas = sesion.execute(text(consulta)).mappings().all()
    return [dict(fila) for fila in filas]


def marcar_resuelto(sesion: Session, conflicto_id: UUID) -> bool:
    resultado = sesion.execute(
        text(
            "UPDATE conflictos_pendientes SET resuelto = true, resuelto_en = now() WHERE id = :id"
        ),
        {"id": conflicto_id},
    )
    return resultado.rowcount > 0
