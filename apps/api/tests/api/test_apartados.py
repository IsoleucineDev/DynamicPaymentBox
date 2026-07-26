import uuid


def _crear_apartado(cliente_api, encabezados, producto, cliente_id, **overrides):
    payload = {
        "sku": producto,
        "cliente_id": str(cliente_id),
        "cantidad": 3,
        "anticipo_pagado": "30.00",
        "monto_total": "100.00",
    }
    payload.update(overrides)
    return cliente_api.post("/apartados", json=payload, headers=encabezados)


def test_ciclo_completo_apartado_liquidado(cliente_api, encabezados, encabezados_jefa, producto, cliente_id):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)

    respuesta = _crear_apartado(cliente_api, encabezados, producto, cliente_id)
    assert respuesta.status_code == 201
    apartado = respuesta.json()
    assert apartado["estado"] == "activo"

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["stock_disponible"] == 7
    assert saldo["apartado"] == 3

    respuesta = cliente_api.post(f"/apartados/{apartado['id']}/liquidar", headers=encabezados)
    assert respuesta.status_code == 200
    assert respuesta.json()["estado"] == "liquidado"

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["apartado"] == 0
    assert saldo["stock_disponible"] == 7


def test_apartado_anticipo_insuficiente_da_409(cliente_api, encabezados, encabezados_jefa, producto, cliente_id):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    respuesta = _crear_apartado(cliente_api, encabezados, producto, cliente_id, anticipo_pagado="5.00")
    assert respuesta.status_code == 409


def test_apartado_sin_stock_suficiente_da_409(cliente_api, encabezados, producto, cliente_id):
    respuesta = _crear_apartado(cliente_api, encabezados, producto, cliente_id, cantidad=3)
    assert respuesta.status_code == 409


def test_cancelar_apartado_regresa_a_stock(cliente_api, encabezados, encabezados_jefa, producto, cliente_id):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    apartado = _crear_apartado(cliente_api, encabezados, producto, cliente_id).json()

    respuesta = cliente_api.post(f"/apartados/{apartado['id']}/cancelar", headers=encabezados)
    assert respuesta.status_code == 200
    assert respuesta.json()["estado"] == "cancelado"

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["stock_disponible"] == 10
    assert saldo["apartado"] == 0


def test_vencer_apartado_regresa_a_stock(cliente_api, encabezados, encabezados_jefa, producto, cliente_id):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    apartado = _crear_apartado(cliente_api, encabezados, producto, cliente_id).json()

    respuesta = cliente_api.post(f"/apartados/{apartado['id']}/vencer", headers=encabezados)
    assert respuesta.status_code == 200
    assert respuesta.json()["estado"] == "vencido"


def test_liquidar_apartado_ya_liquidado_da_409(cliente_api, encabezados, encabezados_jefa, producto, cliente_id):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    apartado = _crear_apartado(cliente_api, encabezados, producto, cliente_id).json()
    cliente_api.post(f"/apartados/{apartado['id']}/liquidar", headers=encabezados)

    respuesta = cliente_api.post(f"/apartados/{apartado['id']}/liquidar", headers=encabezados)
    assert respuesta.status_code == 409


def test_liquidar_apartado_inexistente_da_404(cliente_api, encabezados):
    respuesta = cliente_api.post(f"/apartados/{uuid.uuid4()}/liquidar", headers=encabezados)
    assert respuesta.status_code == 404


def test_listar_apartados_filtra_por_estado(cliente_api, encabezados, encabezados_jefa, producto, cliente_id):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    _crear_apartado(cliente_api, encabezados, producto, cliente_id)

    respuesta = cliente_api.get("/apartados", params={"estado": "activo"})
    assert respuesta.status_code == 200
    assert all(a["estado"] == "activo" for a in respuesta.json())


def test_crear_apartado_respeta_id_del_cliente(cliente_api, encabezados, encabezados_jefa, producto, cliente_id):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    apartado_id = str(uuid.uuid4())

    respuesta = _crear_apartado(cliente_api, encabezados, producto, cliente_id, id=apartado_id)
    assert respuesta.status_code == 201
    assert respuesta.json()["id"] == apartado_id


def test_crear_apartado_con_id_repetido_es_idempotente(cliente_api, encabezados, encabezados_jefa, producto, cliente_id):
    """Como con las ventas: reenviar el mismo id (por un reintento del
    conector) no debe crear un segundo apartado ni descontar el stock dos veces."""
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    apartado_id = str(uuid.uuid4())

    primera = _crear_apartado(cliente_api, encabezados, producto, cliente_id, id=apartado_id)
    segunda = _crear_apartado(cliente_api, encabezados, producto, cliente_id, id=apartado_id)

    assert primera.status_code == 201
    assert segunda.status_code == 201
    assert primera.json() == segunda.json()

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["stock_disponible"] == 7
    assert saldo["apartado"] == 3


def test_liquidar_apartado_con_movimiento_id_repetido_es_idempotente(
    cliente_api, encabezados, encabezados_jefa, producto, cliente_id
):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    apartado = _crear_apartado(cliente_api, encabezados, producto, cliente_id).json()
    movimiento_id = str(uuid.uuid4())

    primera = cliente_api.post(
        f"/apartados/{apartado['id']}/liquidar",
        json={"movimiento_id": movimiento_id},
        headers=encabezados,
    )
    segunda = cliente_api.post(
        f"/apartados/{apartado['id']}/liquidar",
        json={"movimiento_id": movimiento_id},
        headers=encabezados,
    )

    assert primera.status_code == 200
    assert segunda.status_code == 200
    assert primera.json()["estado"] == segunda.json()["estado"] == "liquidado"
