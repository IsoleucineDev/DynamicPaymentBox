from uuid import uuid4

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from src.api.dependencias import obtener_usuario_actual
from src.api.esquemas import ProveedorCrear, ProveedorRespuesta
from src.infraestructura import proveedores as repo_proveedores
from src.infraestructura.db import obtener_sesion

router = APIRouter(prefix="/proveedores", tags=["proveedores"])


@router.post("", response_model=ProveedorRespuesta, status_code=201)
def crear_proveedor_endpoint(
    payload: ProveedorCrear,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
):
    if payload.id:
        existente = repo_proveedores.obtener_proveedor(sesion, payload.id)
        if existente is not None:
            return existente

    return repo_proveedores.crear_proveedor(
        sesion, id=payload.id or uuid4(), nombre=payload.nombre, contacto=payload.contacto
    )


@router.get("", response_model=list[ProveedorRespuesta])
def listar_proveedores_endpoint(sesion: Session = Depends(obtener_sesion)):
    return repo_proveedores.listar_proveedores(sesion)
