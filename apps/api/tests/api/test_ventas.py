import uuid


def test_venta_un_articulo_descuenta_stock(cliente_api, encabezados, encabezados_jefa, producto):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)

    respuesta = cliente_api.post(
        "/ventas",
        json={
            "items": [{"sku": producto, "cantidad": 4, "precio_unitario": "50.00"}],
            "metodo_pago": "efectivo",
        },
        headers=encabezados,
    )
    assert respuesta.status_code == 201
    venta = respuesta.json()
    assert venta["metodo_pago"] == "efectivo"
    assert venta["monto_total"] == "200.00"
    assert len(venta["items"]) == 1
    assert venta["items"][0]["tipo_movimiento"] == "VENTA"

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["stock_disponible"] == 6


def test_venta_varios_articulos_en_un_ticket(cliente_api, encabezados, encabezados_jefa, producto, sku):
    otro_sku = f"{sku}-B"
    cliente_api.post(
        "/productos", json={"sku": otro_sku, "nombre": "Otro producto", "precio": "30.00"}, headers=encabezados_jefa
    )
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    cliente_api.post("/inventario/ajustes", json={"sku": otro_sku, "cantidad": 10}, headers=encabezados_jefa)

    respuesta = cliente_api.post(
        "/ventas",
        json={
            "items": [
                {"sku": producto, "cantidad": 2, "precio_unitario": "50.00"},
                {"sku": otro_sku, "cantidad": 1, "precio_unitario": "30.00"},
            ],
            "metodo_pago": "tarjeta",
        },
        headers=encabezados,
    )
    assert respuesta.status_code == 201
    venta = respuesta.json()
    assert venta["monto_total"] == "130.00"
    assert len(venta["items"]) == 2

    saldo_producto = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    saldo_otro = cliente_api.get(f"/productos/{otro_sku}").json()["saldo"]
    assert saldo_producto["stock_disponible"] == 8
    assert saldo_otro["stock_disponible"] == 9


def test_venta_sin_stock_da_409(cliente_api, encabezados, producto):
    respuesta = cliente_api.post(
        "/ventas",
        json={"items": [{"sku": producto, "cantidad": 1, "precio_unitario": "50.00"}], "metodo_pago": "efectivo"},
        headers=encabezados,
    )
    assert respuesta.status_code == 409


def test_venta_sin_articulos_da_409(cliente_api, encabezados):
    respuesta = cliente_api.post(
        "/ventas", json={"items": [], "metodo_pago": "efectivo"}, headers=encabezados
    )
    assert respuesta.status_code == 409


def test_venta_producto_inexistente_da_404(cliente_api, encabezados):
    respuesta = cliente_api.post(
        "/ventas",
        json={
            "items": [{"sku": "NO-EXISTE-XYZ", "cantidad": 1, "precio_unitario": "10.00"}],
            "metodo_pago": "efectivo",
        },
        headers=encabezados,
    )
    assert respuesta.status_code == 404


def test_venta_respeta_ids_del_cliente(cliente_api, encabezados, encabezados_jefa, producto):
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    venta_id = str(uuid.uuid4())
    movimiento_id = str(uuid.uuid4())

    respuesta = cliente_api.post(
        "/ventas",
        json={
            "id": venta_id,
            "items": [
                {"sku": producto, "cantidad": 2, "precio_unitario": "50.00", "movimiento_id": movimiento_id}
            ],
            "metodo_pago": "efectivo",
        },
        headers=encabezados,
    )
    assert respuesta.status_code == 201
    venta = respuesta.json()
    assert venta["id"] == venta_id
    assert venta["items"][0]["id"] == movimiento_id


def test_venta_con_id_repetido_es_idempotente(cliente_api, encabezados, encabezados_jefa, producto):
    """El conector de PowerSync puede reintentar la misma subida si se pierde
    la respuesta — reenviar el mismo id de ticket no debe duplicar la venta."""
    cliente_api.post("/inventario/ajustes", json={"sku": producto, "cantidad": 10}, headers=encabezados_jefa)
    venta_id = str(uuid.uuid4())
    payload = {
        "id": venta_id,
        "items": [{"sku": producto, "cantidad": 2, "precio_unitario": "50.00"}],
        "metodo_pago": "efectivo",
    }

    primera = cliente_api.post("/ventas", json=payload, headers=encabezados)
    segunda = cliente_api.post("/ventas", json=payload, headers=encabezados)

    assert primera.status_code == 201
    assert segunda.status_code == 201
    assert primera.json()["id"] == segunda.json()["id"] == venta_id

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["stock_disponible"] == 8


def test_ajuste_negativo_deja_stock_en_negativo_da_409(cliente_api, encabezados_jefa, producto):
    respuesta = cliente_api.post(
        "/inventario/ajustes", json={"sku": producto, "cantidad": -1}, headers=encabezados_jefa
    )
    assert respuesta.status_code == 409


def test_ajuste_con_rol_cajero_da_403(cliente_api, encabezados, producto):
    respuesta = cliente_api.post(
        "/inventario/ajustes", json={"sku": producto, "cantidad": 5}, headers=encabezados
    )
    assert respuesta.status_code == 403
