from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from src.api.dependencias import obtener_usuario_actual, requerir_jefa
from src.api.esquemas import ConflictoCrear, ConflictoRespuesta
from src.infraestructura import conflictos as repo_conflictos
from src.infraestructura.db import obtener_sesion

router = APIRouter(prefix="/conflictos", tags=["conflictos"])


@router.post("", response_model=ConflictoRespuesta, status_code=201)
def registrar_conflicto_endpoint(
    payload: ConflictoCrear,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
):
    """El conector de PowerSync llama aquí cuando el servidor rechaza de
    forma permanente una operación que un cliente hizo sin conexión (ej. dos
    apartados sobre la última pieza en stock) — queda para que un empleado
    la resuelva manualmente con el cliente."""
    return repo_conflictos.registrar_conflicto(
        sesion,
        tabla=payload.tabla,
        operacion=payload.operacion,
        datos=payload.datos,
        motivo=payload.motivo,
        usuario_id=usuario_id,
    )


@router.get("", response_model=list[ConflictoRespuesta])
def listar_conflictos_endpoint(
    solo_pendientes: bool = True,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(obtener_usuario_actual),
):
    return repo_conflictos.listar_conflictos(sesion, solo_pendientes=solo_pendientes)


@router.post("/{conflicto_id}/resolver", status_code=204)
def resolver_conflicto_endpoint(
    conflicto_id: UUID,
    sesion: Session = Depends(obtener_sesion),
    usuario_id=Depends(requerir_jefa),
):
    if not repo_conflictos.marcar_resuelto(sesion, conflicto_id):
        raise HTTPException(status_code=404, detail=f"Conflicto '{conflicto_id}' no encontrado.")
