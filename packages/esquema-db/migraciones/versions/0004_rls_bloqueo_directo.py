"""RLS en las tablas de negocio, sin policies (bloqueo por defecto)

Revision ID: 0004
Revises: 0003
Create Date: 2026-07-26
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLAS = [
    "usuarios",
    "clientes",
    "proveedores",
    "productos",
    "pedidos_proveedor",
    "apartados",
    "movimientos_inventario",
    "ventas",
    "conflictos_pendientes",
    "tareas",
]


def upgrade() -> None:
    # El backend siempre escribe con un rol que tiene BYPASSRLS (el usuario
    # de servicio en Supabase, o el superusuario 'postgres' en desarrollo
    # local) — habilitar RLS no le afecta. Tampoco afecta a PowerSync, que
    # replica por WAL lógico (también bypassa RLS). Lo que sí cierra es el
    # acceso directo a estas tablas vía la API REST autogenerada de
    # Supabase (PostgREST) con la llave anon/authenticated: sin políticas,
    # RLS deniega todo por defecto. No hace falta 'auth.uid()' ni nada
    # específico de Supabase — por eso esto puede vivir en Alembic junto
    # con el resto del esquema, en vez de ser un paso manual más.
    for tabla in TABLAS:
        op.execute(f'ALTER TABLE "{tabla}" ENABLE ROW LEVEL SECURITY;')


def downgrade() -> None:
    for tabla in TABLAS:
        op.execute(f'ALTER TABLE "{tabla}" DISABLE ROW LEVEL SECURITY;')
