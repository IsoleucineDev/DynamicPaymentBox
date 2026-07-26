"""conflictos pendientes

Revision ID: 0002
Revises: 0001
Create Date: 2026-07-26
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Cuando un cliente offline (PWA) reenvía una operación que el backend ya
    # no puede aplicar (ej. alguien más vendió la última pieza mientras
    # estaba sin conexión), el conector de PowerSync la descarta del
    # reintento automático y la registra aquí para que un empleado la
    # resuelva manualmente con el cliente — ver src/sync/conector.ts.
    op.execute(
        """
        CREATE TABLE conflictos_pendientes (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tabla TEXT NOT NULL,
            operacion TEXT NOT NULL,
            datos JSONB,
            motivo TEXT NOT NULL,
            usuario_id UUID REFERENCES usuarios(id),
            resuelto BOOLEAN NOT NULL DEFAULT false,
            creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
            resuelto_en TIMESTAMPTZ
        );

        CREATE INDEX idx_conflictos_pendientes_resuelto ON conflictos_pendientes(resuelto);
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS conflictos_pendientes;")
