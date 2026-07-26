from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session


def crear_proveedor(sesion: Session, *, id: UUID, nombre: str, contacto: str | None) -> dict:
    fila = (
        sesion.execute(
            text(
                """
                INSERT INTO proveedores (id, nombre, contacto)
                VALUES (:id, :nombre, :contacto)
                RETURNING *
                """
            ),
            {"id": id, "nombre": nombre, "contacto": contacto},
        )
        .mappings()
        .one()
    )
    return dict(fila)


def obtener_proveedor(sesion: Session, proveedor_id: UUID) -> dict | None:
    fila = (
        sesion.execute(text("SELECT * FROM proveedores WHERE id = :id"), {"id": proveedor_id})
        .mappings()
        .first()
    )
    return dict(fila) if fila else None


def listar_proveedores(sesion: Session) -> list[dict]:
    filas = sesion.execute(text("SELECT * FROM proveedores ORDER BY nombre")).mappings().all()
    return [dict(fila) for fila in filas]
