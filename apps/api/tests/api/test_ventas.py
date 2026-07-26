import uuid


def test_venta_descuenta_stock(cliente_api, encabezados, producto):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados)

    respuesta = cliente_api.post("/ventas", json={"sku": producto, "cantidad": 4}, headers=encabezados)
    assert respuesta.status_code == 201
    assert respuesta.json()["tipo_movimiento"] == "VENTA"

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["stock_disponible"] == 6


def test_venta_sin_stock_da_409(cliente_api, encabezados, producto):
    respuesta = cliente_api.post("/ventas", json={"sku": producto, "cantidad": 1}, headers=encabezados)
    assert respuesta.status_code == 409


def test_venta_producto_inexistente_da_404(cliente_api, encabezados):
    respuesta = cliente_api.post(
        "/ventas", json={"sku": "NO-EXISTE-XYZ", "cantidad": 1}, headers=encabezados
    )
    assert respuesta.status_code == 404


def test_ajuste_negativo_deja_stock_en_negativo_da_409(cliente_api, encabezados, producto):
    respuesta = cliente_api.post(
        "/inventario/ajustes", json={"sku": producto, "cantidad": -1}, headers=encabezados
    )
    assert respuesta.status_code == 409


def test_venta_respeta_movimiento_id_del_cliente(cliente_api, encabezados, producto):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados)
    movimiento_id = str(uuid.uuid4())

    respuesta = cliente_api.post(
        "/ventas",
        json={"sku": producto, "cantidad": 2, "movimiento_id": movimiento_id},
        headers=encabezados,
    )
    assert respuesta.status_code == 201
    assert respuesta.json()["id"] == movimiento_id


def test_venta_con_movimiento_id_repetido_es_idempotente(cliente_api, encabezados, producto):
    """El conector de PowerSync puede reintentar la misma subida si se pierde
    la respuesta — reenviar el mismo movimiento_id no debe duplicar la venta."""
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados)
    movimiento_id = str(uuid.uuid4())
    payload = {"sku": producto, "cantidad": 2, "movimiento_id": movimiento_id}

    primera = cliente_api.post("/ventas", json=payload, headers=encabezados)
    segunda = cliente_api.post("/ventas", json=payload, headers=encabezados)

    assert primera.status_code == 201
    assert segunda.status_code == 201
    assert primera.json()["id"] == segunda.json()["id"] == movimiento_id

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["stock_disponible"] == 8
