"""Jobs que corren periódicamente dentro del propio proceso de la API (no
hay un runner de cron separado — el backend "corre en un solo lugar", ver
README). El disparador vive en src/main.py (lifespan + APScheduler);
este módulo solo tiene la lógica de cada job, para poder probarla sin
levantar el scheduler."""

import logging
from datetime import date
from uuid import UUID

from src.dominio import EstadoApartado, Origen, vencer_apartado
from src.infraestructura import apartados as repo_apartados
from src.infraestructura.db import sesion_bd
from src.infraestructura.ledger import insertar_movimiento

logger = logging.getLogger(__name__)

# Mismo UUID que siembra la migración 0006 — ver ese archivo para el motivo
# (movimientos_inventario.usuario_id es NOT NULL, un job necesita
# atribuirse a un usuario real igual que cualquier acción interactiva).
USUARIO_SISTEMA_ID = UUID("00000000-0000-0000-0000-000000000000")


def vencer_apartados_caducados() -> int:
    """Recorre los apartados activos con fecha_limite vencida y los marca
    'vencido' (libera el stock reservado). Una transacción corta por
    apartado — así uno que falle no bloquea a los demás, y no se mantiene
    un lock largo sobre toda la tabla mientras se procesan todos."""
    hoy = date.today()
    with sesion_bd() as sesion:
        candidatos = [
            apartado.id
            for apartado in repo_apartados.listar_apartados(sesion, estado=EstadoApartado.ACTIVO)
            if apartado.fecha_limite < hoy
        ]

    vencidos = 0
    for apartado_id in candidatos:
        try:
            with sesion_bd() as sesion:
                apartado = repo_apartados.obtener_apartado(sesion, apartado_id, bloquear=True)
                # Re-chequeo tras el lock: pudo haberse liquidado o
                # cancelado entre el listado (sin lock) y ahora.
                if (
                    apartado is None
                    or apartado.estado != EstadoApartado.ACTIVO
                    or apartado.fecha_limite >= hoy
                ):
                    continue
                movimiento, apartado_actualizado = vencer_apartado(
                    apartado, usuario_id=USUARIO_SISTEMA_ID, origen=Origen.CLOUD
                )
                insertar_movimiento(sesion, movimiento)
                repo_apartados.actualizar_estado_apartado(sesion, apartado.id, apartado_actualizado.estado)
                vencidos += 1
        except Exception:
            logger.exception("No se pudo vencer el apartado %s", apartado_id)

    return vencidos
