import uuid
from datetime import date, timedelta

from sqlalchemy import text

from src.tareas_periodicas import vencer_apartados_caducados
from tests.api.conftest import engine


def _crear_apartado_directo(*, sku, cliente_id, fecha_limite, estado="activo"):
    """Mismo motivo que la fixture `producto`: la API no deja crear un
    apartado con fecha_limite en el pasado (crear_apartado lo rechaza), así
    que para probar el job hay que insertarlo directo, sin pasar por
    /apartados."""
    apartado_id = uuid.uuid4()
    with engine.begin() as conexion:
        conexion.execute(
            text(
                """
                INSERT INTO apartados
                    (id, sku, cliente_id, cantidad, anticipo_pagado, monto_total, fecha_limite, estado)
                VALUES
                    (:id, :sku, :cliente_id, 3, 30.00, 100.00, :fecha_limite, :estado)
                """
            ),
            {"id": apartado_id, "sku": sku, "cliente_id": cliente_id, "fecha_limite": fecha_limite, "estado": estado},
        )
        conexion.execute(
            text(
                """
                INSERT INTO movimientos_inventario
                    (sku, tipo_movimiento, cantidad, usuario_id, origen, referencia_id)
                VALUES
                    (:sku, 'RESERVA_APARTADO', 3, '00000000-0000-0000-0000-000000000000', 'cloud', :apartado_id)
                """
            ),
            {"sku": sku, "apartado_id": apartado_id},
        )
    return apartado_id


def test_vence_apartado_activo_con_fecha_pasada(cliente_api, encabezados_jefa, producto):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    cliente_id = uuid.uuid4()
    with engine.begin() as conexion:
        conexion.execute(
            text("INSERT INTO clientes (id, nombre) VALUES (:id, 'Cliente Test')"), {"id": cliente_id}
        )
    apartado_id = _crear_apartado_directo(
        sku=producto, cliente_id=cliente_id, fecha_limite=date.today() - timedelta(days=1)
    )

    vencidos = vencer_apartados_caducados()
    assert vencidos == 1

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["stock_disponible"] == 10
    assert saldo["apartado"] == 0

    with engine.begin() as conexion:
        fila = conexion.execute(
            text("SELECT estado FROM apartados WHERE id = :id"), {"id": apartado_id}
        ).mappings().one()
    assert fila["estado"] == "vencido"


def test_no_toca_apartado_activo_con_fecha_futura(cliente_api, encabezados_jefa, producto):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    cliente_id = uuid.uuid4()
    with engine.begin() as conexion:
        conexion.execute(
            text("INSERT INTO clientes (id, nombre) VALUES (:id, 'Cliente Test')"), {"id": cliente_id}
        )
    apartado_id = _crear_apartado_directo(
        sku=producto, cliente_id=cliente_id, fecha_limite=date.today() + timedelta(days=15)
    )

    vencer_apartados_caducados()

    with engine.begin() as conexion:
        fila = conexion.execute(
            text("SELECT estado FROM apartados WHERE id = :id"), {"id": apartado_id}
        ).mappings().one()
    assert fila["estado"] == "activo"
