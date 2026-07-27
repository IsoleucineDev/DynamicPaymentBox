"""usuario de sistema para el ledger de jobs programados

Revision ID: 0006
Revises: 0005
Create Date: 2026-07-27
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0006"
down_revision: Union[str, None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

USUARIO_SISTEMA_ID = "00000000-0000-0000-0000-000000000000"


def upgrade() -> None:
    # movimientos_inventario.usuario_id es NOT NULL REFERENCES usuarios(id)
    # — los movimientos que genera un job programado (ver
    # src/tareas_periodicas.py) igual necesitan atribuirse a alguien. UUID
    # fijo conocido en vez de un paso manual: así existe en cualquier
    # ambiente (local, tests, producción) sin configuración adicional.
    # 'rol' no tiene un valor "sistema" en el CHECK — no vale la pena
    # agregar uno solo para esto, este usuario nunca inicia sesión de
    # verdad.
    op.execute(
        f"""
        INSERT INTO usuarios (id, nombre, rol, activo)
        VALUES ('{USUARIO_SISTEMA_ID}', 'Sistema (jobs programados)', 'jefa', true);
        """
    )


def downgrade() -> None:
    op.execute(f"DELETE FROM usuarios WHERE id = '{USUARIO_SISTEMA_ID}';")
