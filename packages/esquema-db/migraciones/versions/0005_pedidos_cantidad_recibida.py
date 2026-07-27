"""cantidad_recibida en pedidos_proveedor

Revision ID: 0005
Revises: 0004
Create Date: 2026-07-27
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Nullable: solo se llena cuando se confirma una llegada. Sirve tanto
    # para que el PATCH de PowerSync lleve la cantidad parcial que tecleó
    # quien confirma (ver src/sync/conector.ts) como para dejar registrado
    # cuánto llegó realmente, aunque haya sido menos de lo esperado.
    op.execute("ALTER TABLE pedidos_proveedor ADD COLUMN cantidad_recibida INTEGER;")


def downgrade() -> None:
    op.execute("ALTER TABLE pedidos_proveedor DROP COLUMN IF EXISTS cantidad_recibida;")
