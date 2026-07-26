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
