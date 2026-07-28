from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session


def crear_tarea(
    sesion: Session,
    *,
    id: UUID,
    tipo: str,
    descripcion: str,
    sku: str | None,
    pedido_id: UUID | None,
    asignado_a: UUID,
    asignado_por: UUID,
    fecha,
) -> dict:
    fila = (
        sesion.execute(
            text(
                """
                INSERT INTO tareas
                    (id, tipo, descripcion, sku, pedido_id, asignado_a, asignado_por, fecha)
                VALUES
                    (:id, :tipo, :descripcion, :sku, :pedido_id, :asignado_a, :asignado_por, :fecha)
                RETURNING *
                """
            ),
            {
                "id": id,
                "tipo": tipo,
                "descripcion": descripcion,
                "sku": sku,
                "pedido_id": pedido_id,
                "asignado_a": asignado_a,
                "asignado_por": asignado_por,
                "fecha": fecha,
            },
        )
        .mappings()
        .one()
    )
    return dict(fila)


def obtener_tarea(sesion: Session, tarea_id: UUID) -> dict | None:
    fila = (
        sesion.execute(text("SELECT * FROM tareas WHERE id = :id"), {"id": tarea_id}).mappings().first()
    )
    return dict(fila) if fila else None


def listar_tareas(sesion: Session, *, asignado_a: UUID | None = None) -> list[dict]:
    consulta = "SELECT * FROM tareas"
    parametros = {}
    if asignado_a is not None:
        consulta += " WHERE asignado_a = :asignado_a"
        parametros["asignado_a"] = asignado_a
    consulta += " ORDER BY fecha"
    filas = sesion.execute(text(consulta), parametros).mappings().all()
    return [dict(fila) for fila in filas]


def marcar_completada(sesion: Session, tarea_id: UUID, completada: bool) -> bool:
    resultado = sesion.execute(
        text(
            """
            UPDATE tareas
            SET completada = :completada,
                completada_en = CASE WHEN :completada THEN now() ELSE NULL END
            WHERE id = :id
            """
        ),
        {"completada": completada, "id": tarea_id},
    )
    return resultado.rowcount > 0
