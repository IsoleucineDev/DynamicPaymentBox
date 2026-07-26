from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session


def crear_cliente(sesion: Session, *, id: UUID, nombre: str, telefono: str | None) -> dict:
    fila = (
        sesion.execute(
            text(
                """
                INSERT INTO clientes (id, nombre, telefono)
                VALUES (:id, :nombre, :telefono)
                RETURNING *
                """
            ),
            {"id": id, "nombre": nombre, "telefono": telefono},
        )
        .mappings()
        .one()
    )
    return dict(fila)


def obtener_cliente(sesion: Session, cliente_id: UUID) -> dict | None:
    fila = (
        sesion.execute(text("SELECT * FROM clientes WHERE id = :id"), {"id": cliente_id})
        .mappings()
        .first()
    )
    return dict(fila) if fila else None


def listar_clientes(sesion: Session) -> list[dict]:
    filas = sesion.execute(text("SELECT * FROM clientes ORDER BY nombre")).mappings().all()
    return [dict(fila) for fila in filas]
