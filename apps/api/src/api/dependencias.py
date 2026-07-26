from dataclasses import dataclass
from uuid import UUID

import jwt
from fastapi import Depends, Header, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from src.config import configuracion
from src.dominio import Origen
from src.infraestructura.db import obtener_sesion


def obtener_origen(x_origen: str | None = Header(default=None, alias="X-Origen")) -> Origen:
    """El origen lo decide quién hizo la llamada, no dónde corre el backend
    (solo hay un backend, en la nube). El conector de PowerSync manda
    'X-Origen: local' cuando reenvía una escritura que se hizo sin conexión;
    cualquier otra llamada (interactiva, en línea) es 'cloud' por default."""
    return Origen.LOCAL if x_origen == "local" else Origen.CLOUD


@dataclass(frozen=True)
class _UsuarioAutenticado:
    id: UUID
    rol: str


def _verificar_token(
    authorization: str | None = Header(default=None),
    sesion: Session = Depends(obtener_sesion),
) -> _UsuarioAutenticado:
    """Verifica el JWT que emite Supabase Auth al iniciar sesión (HS256, con
    el 'JWT Secret' legacy del proyecto — mismo valor que ya usa PowerSync,
    ver infra/powersync/README.md). El id del usuario sale del claim 'sub';
    también se confirma contra la tabla usuarios que siga activo, para que
    desactivar a alguien surta efecto antes de que expire su token."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Falta el header Authorization: Bearer <token>.")
    token = authorization.removeprefix("Bearer ")
    try:
        payload = jwt.decode(
            token,
            configuracion.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
        )
    except jwt.InvalidTokenError as error:
        raise HTTPException(status_code=401, detail="Token inválido o expirado.") from error

    usuario_id = UUID(payload["sub"])
    fila = (
        sesion.execute(text("SELECT rol, activo FROM usuarios WHERE id = :id"), {"id": usuario_id})
        .mappings()
        .first()
    )
    if fila is None or not fila["activo"]:
        raise HTTPException(status_code=401, detail="Usuario no encontrado o inactivo.")
    return _UsuarioAutenticado(id=usuario_id, rol=fila["rol"])


def obtener_usuario_actual(usuario: _UsuarioAutenticado = Depends(_verificar_token)) -> UUID:
    return usuario.id


def requerir_jefa(usuario: _UsuarioAutenticado = Depends(_verificar_token)) -> UUID:
    """Igual que obtener_usuario_actual, pero además exige rol 'jefa' —
    para acciones de catálogo/inventario/conflictos que no son de la
    operación diaria de caja."""
    if usuario.rol != "jefa":
        raise HTTPException(status_code=403, detail="Esta acción requiere el rol 'jefa'.")
    return usuario.id
