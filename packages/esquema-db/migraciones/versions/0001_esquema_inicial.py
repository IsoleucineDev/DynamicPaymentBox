"""esquema inicial

Revision ID: 0001
Revises:
Create Date: 2026-07-26
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto;")

    op.execute(
        """
        CREATE OR REPLACE FUNCTION fn_actualizar_timestamp()
        RETURNS TRIGGER AS $$
        BEGIN
            NEW.actualizado_en = now();
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
        """
    )

    # usuarios: id pensado para coincidir con auth.users.id de Supabase Auth.
    # No se declara como FK a auth.users porque el nodo local no tiene ese
    # esquema; la coincidencia de id es una convención de aplicación, no de BD.
    op.execute(
        """
        CREATE TABLE usuarios (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            nombre TEXT NOT NULL,
            rol TEXT NOT NULL CHECK (rol IN ('cajero', 'jefa')),
            activo BOOLEAN NOT NULL DEFAULT true,
            creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        """
    )

    op.execute(
        """
        CREATE TABLE clientes (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            nombre TEXT NOT NULL,
            telefono TEXT,
            creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        """
    )

    op.execute(
        """
        CREATE TABLE proveedores (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            nombre TEXT NOT NULL,
            contacto TEXT,
            creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        """
    )

    op.execute(
        """
        CREATE TABLE productos (
            sku TEXT PRIMARY KEY,
            nombre TEXT NOT NULL,
            descripcion TEXT,
            categoria TEXT,
            precio NUMERIC(12, 2) NOT NULL CHECK (precio >= 0),
            foto_url TEXT,
            stock_minimo INTEGER NOT NULL DEFAULT 0 CHECK (stock_minimo >= 0),
            activo BOOLEAN NOT NULL DEFAULT true,
            creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
            actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE TRIGGER trg_productos_actualizado_en
            BEFORE UPDATE ON productos
            FOR EACH ROW EXECUTE FUNCTION fn_actualizar_timestamp();
        """
    )

    op.execute(
        """
        CREATE TABLE pedidos_proveedor (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            sku TEXT NOT NULL REFERENCES productos(sku),
            proveedor_id UUID NOT NULL REFERENCES proveedores(id),
            cantidad_esperada INTEGER NOT NULL CHECK (cantidad_esperada > 0),
            fecha_estimada_llegada DATE,
            estado TEXT NOT NULL DEFAULT 'pendiente'
                CHECK (estado IN ('pendiente', 'en_transito', 'recibido', 'cancelado')),
            creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
            actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE INDEX idx_pedidos_proveedor_sku ON pedidos_proveedor(sku);

        CREATE TRIGGER trg_pedidos_proveedor_actualizado_en
            BEFORE UPDATE ON pedidos_proveedor
            FOR EACH ROW EXECUTE FUNCTION fn_actualizar_timestamp();
        """
    )

    op.execute(
        """
        CREATE TABLE apartados (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            sku TEXT NOT NULL REFERENCES productos(sku),
            cliente_id UUID NOT NULL REFERENCES clientes(id),
            cantidad INTEGER NOT NULL CHECK (cantidad > 0),
            anticipo_pagado NUMERIC(12, 2) NOT NULL CHECK (anticipo_pagado >= 0),
            monto_total NUMERIC(12, 2) NOT NULL CHECK (monto_total > 0),
            fecha_limite DATE NOT NULL,
            estado TEXT NOT NULL DEFAULT 'activo'
                CHECK (estado IN ('activo', 'vencido', 'liquidado', 'cancelado')),
            creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
            actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE INDEX idx_apartados_sku ON apartados(sku);
        CREATE INDEX idx_apartados_estado_fecha_limite ON apartados(estado, fecha_limite);

        CREATE TRIGGER trg_apartados_actualizado_en
            BEFORE UPDATE ON apartados
            FOR EACH ROW EXECUTE FUNCTION fn_actualizar_timestamp();
        """
    )

    # Ledger append-only: ninguna escritura de negocio debe hacer UPDATE aquí,
    # solo INSERT. Los saldos se derivan en la vista saldos_inventario.
    #
    # Efecto de cada tipo de movimiento sobre los tres saldos:
    #   COMPRA              -> en_pedido += cantidad
    #   LLEGADA_PEDIDO      -> en_pedido -= cantidad, stock_disponible += cantidad
    #   RESERVA_APARTADO    -> stock_disponible -= cantidad, apartado += cantidad
    #   LIBERACION_APARTADO -> apartado -= cantidad, stock_disponible += cantidad (cancelación/vencimiento)
    #   VENTA (sin referencia_id)      -> stock_disponible -= cantidad (venta directa de mostrador)
    #   VENTA (con referencia_id)      -> apartado -= cantidad (liquidación de un apartado existente)
    #   AJUSTE              -> stock_disponible += cantidad (cantidad puede ser negativa, es la única excepción)
    op.execute(
        """
        CREATE TABLE movimientos_inventario (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            sku TEXT NOT NULL REFERENCES productos(sku),
            tipo_movimiento TEXT NOT NULL CHECK (tipo_movimiento IN (
                'COMPRA', 'VENTA', 'RESERVA_APARTADO', 'LIBERACION_APARTADO',
                'AJUSTE', 'LLEGADA_PEDIDO'
            )),
            cantidad INTEGER NOT NULL CHECK (
                (tipo_movimiento = 'AJUSTE' AND cantidad <> 0)
                OR (tipo_movimiento <> 'AJUSTE' AND cantidad > 0)
            ),
            "timestamp" TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
            usuario_id UUID NOT NULL REFERENCES usuarios(id),
            origen TEXT NOT NULL CHECK (origen IN ('local', 'cloud')),
            -- Referencia opcional al apartado o pedido_proveedor relacionado.
            -- No lleva FK de base de datos porque puede apuntar a cualquiera
            -- de las dos tablas según tipo_movimiento.
            referencia_id UUID
        );

        CREATE INDEX idx_movimientos_sku ON movimientos_inventario(sku);
        CREATE INDEX idx_movimientos_timestamp ON movimientos_inventario("timestamp");
        CREATE INDEX idx_movimientos_referencia_id ON movimientos_inventario(referencia_id);
        """
    )

    op.execute(
        """
        CREATE VIEW saldos_inventario AS
        SELECT
            p.sku,
            COALESCE(SUM(delta.stock), 0)::INTEGER AS stock_disponible,
            COALESCE(SUM(delta.pedido), 0)::INTEGER AS en_pedido,
            COALESCE(SUM(delta.apartado), 0)::INTEGER AS apartado
        FROM productos p
        LEFT JOIN LATERAL (
            SELECT
                CASE m.tipo_movimiento
                    WHEN 'LLEGADA_PEDIDO' THEN m.cantidad
                    WHEN 'LIBERACION_APARTADO' THEN m.cantidad
                    WHEN 'AJUSTE' THEN m.cantidad
                    WHEN 'VENTA' THEN CASE WHEN m.referencia_id IS NULL THEN -m.cantidad ELSE 0 END
                    WHEN 'RESERVA_APARTADO' THEN -m.cantidad
                    ELSE 0
                END AS stock,
                CASE m.tipo_movimiento
                    WHEN 'COMPRA' THEN m.cantidad
                    WHEN 'LLEGADA_PEDIDO' THEN -m.cantidad
                    ELSE 0
                END AS pedido,
                CASE m.tipo_movimiento
                    WHEN 'RESERVA_APARTADO' THEN m.cantidad
                    WHEN 'LIBERACION_APARTADO' THEN -m.cantidad
                    WHEN 'VENTA' THEN CASE WHEN m.referencia_id IS NOT NULL THEN -m.cantidad ELSE 0 END
                    ELSE 0
                END AS apartado
            FROM movimientos_inventario m
            WHERE m.sku = p.sku
        ) delta ON true
        GROUP BY p.sku;
        """
    )

    # tareas: operativas (texto libre) o ligadas a inventario (sku y/o pedido).
    op.execute(
        """
        CREATE TABLE tareas (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            tipo TEXT NOT NULL CHECK (tipo IN ('operativa', 'inventario')),
            descripcion TEXT NOT NULL,
            sku TEXT REFERENCES productos(sku),
            pedido_id UUID REFERENCES pedidos_proveedor(id),
            asignado_a UUID NOT NULL REFERENCES usuarios(id),
            asignado_por UUID NOT NULL REFERENCES usuarios(id),
            fecha DATE NOT NULL,
            completada BOOLEAN NOT NULL DEFAULT false,
            completada_en TIMESTAMPTZ,
            creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE INDEX idx_tareas_asignado_a_fecha ON tareas(asignado_a, fecha);
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS tareas;")
    op.execute("DROP VIEW IF EXISTS saldos_inventario;")
    op.execute("DROP TABLE IF EXISTS movimientos_inventario;")
    op.execute("DROP TABLE IF EXISTS apartados;")
    op.execute("DROP TABLE IF EXISTS pedidos_proveedor;")
    op.execute("DROP TABLE IF EXISTS productos;")
    op.execute("DROP TABLE IF EXISTS proveedores;")
    op.execute("DROP TABLE IF EXISTS clientes;")
    op.execute("DROP TABLE IF EXISTS usuarios;")
    op.execute("DROP FUNCTION IF EXISTS fn_actualizar_timestamp();")
