from uuid import UUID

from fastapi import Depends, Header, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from src.dominio import Origen
from src.infraestructura.db import obtener_sesion


def obtener_origen(x_origen: str | None = Header(default=None, alias="X-Origen")) -> Origen:
    """El origen lo decide quién hizo la llamada, no dónde corre el backend
    (solo hay un backend, en la nube). El conector de PowerSync manda
    'X-Origen: local' cuando reenvía una escritura que se hizo sin conexión;
    cualquier otra llamada (interactiva, en línea) es 'cloud' por default."""
    return Origen.LOCAL if x_origen == "local" else Origen.CLOUD


def obtener_usuario_actual(
    x_usuario_id: str = Header(alias="X-Usuario-Id"),
    sesion: Session = Depends(obtener_sesion),
) -> UUID:
    """Placeholder de autenticación: identifica al usuario por un header que
    manda el cliente. Se reemplaza por verificación real de un JWT de
    Supabase Auth al integrar el módulo de Roles y Permisos — por ahora solo
    se valida que el usuario exista y esté activo."""
    try:
        usuario_id = UUID(x_usuario_id)
    except ValueError as error:
        raise HTTPException(status_code=401, detail="X-Usuario-Id inválido.") from error

    fila = (
        sesion.execute(text("SELECT activo FROM usuarios WHERE id = :id"), {"id": usuario_id})
        .mappings()
        .first()
    )
    if fila is None or not fila["activo"]:
        raise HTTPException(status_code=401, detail="Usuario no encontrado o inactivo.")
    return usuario_id
