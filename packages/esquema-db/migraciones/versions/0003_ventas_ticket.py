"""ventas (ticket) y columnas de línea de venta en el ledger

Revision ID: 0003
Revises: 0002
Create Date: 2026-07-26
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Una venta de mostrador normalmente tiene varios artículos: `ventas` es
    # el encabezado del ticket (método de pago, total, para el recibo);
    # cada artículo sigue siendo un evento VENTA independiente en el ledger,
    # pero ahora referencia el ticket vía venta_id (no reutiliza
    # referencia_id, que ya significa "apartado que se está liquidando").
    op.execute(
        """
        CREATE TABLE ventas (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            metodo_pago TEXT NOT NULL CHECK (metodo_pago IN ('efectivo', 'tarjeta', 'transferencia')),
            monto_total NUMERIC(12, 2) NOT NULL CHECK (monto_total >= 0),
            usuario_id UUID NOT NULL REFERENCES usuarios(id),
            origen TEXT NOT NULL CHECK (origen IN ('local', 'cloud')),
            "timestamp" TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
        );

        ALTER TABLE movimientos_inventario
            ADD COLUMN venta_id UUID REFERENCES ventas(id),
            ADD COLUMN precio_unitario NUMERIC(12, 2);

        CREATE INDEX idx_movimientos_venta_id ON movimientos_inventario(venta_id);
        """
    )


def downgrade() -> None:
    op.execute(
        """
        DROP INDEX IF EXISTS idx_movimientos_venta_id;
        ALTER TABLE movimientos_inventario
            DROP COLUMN IF EXISTS venta_id,
            DROP COLUMN IF EXISTS precio_unitario;
        DROP TABLE IF EXISTS ventas;
        """
    )
