from dataclasses import dataclass
from uuid import UUID

import jwt
from fastapi import Depends, Header, HTTPException
from jwt import PyJWKClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from src.config import configuracion
from src.dominio import Origen
from src.infraestructura.db import obtener_sesion

_jwks_client: PyJWKClient | None = None


def _clave_publica_para(token: str):
    """Trae la llave pública que firmó este token desde el JWKS de Supabase
    (identificada por el 'kid' del header del JWT) — reemplaza el 'JWT
    Secret' HS256 legacy: este proyecto usa llaves asimétricas (ES256), ver
    infra/supabase/README.md. PyJWKClient cachea el JWKS, no pega a red en
    cada request. Función separada (en vez de inline) para poder
    reemplazarla en tests/api/conftest.py con una llave de prueba local, sin
    depender de red ni de credenciales reales al correr la suite."""
    global _jwks_client
    if _jwks_client is None:
        _jwks_client = PyJWKClient(configuracion.supabase_jwks_url)
    return _jwks_client.get_signing_key_from_jwt(token).key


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
    """Verifica el JWT que emite Supabase Auth al iniciar sesión (firma
    asimétrica ES256, contra el JWKS del proyecto — ver
    _clave_publica_para). El id del usuario sale del claim 'sub'; también
    se confirma contra la tabla usuarios que siga activo, para que
    desactivar a alguien surta efecto antes de que expire su token."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Falta el header Authorization: Bearer <token>.")
    token = authorization.removeprefix("Bearer ")
    try:
        clave_publica = _clave_publica_para(token)
        payload = jwt.decode(
            token,
            clave_publica,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
        )
    except (jwt.InvalidTokenError, jwt.PyJWKClientError) as error:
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
