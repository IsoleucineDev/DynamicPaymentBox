import uuid


def test_ciclo_completo_pedido(cliente_api, encabezados, producto, proveedor_id):
    respuesta = cliente_api.post(
        "/pedidos",
        json={"sku": producto, "proveedor_id": str(proveedor_id), "cantidad_esperada": 20},
        headers=encabezados,
    )
    assert respuesta.status_code == 201
    pedido = respuesta.json()
    assert pedido["estado"] == "pendiente"

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["en_pedido"] == 20

    respuesta = cliente_api.post(
        f"/pedidos/{pedido['id']}/confirmar-llegada", json={}, headers=encabezados
    )
    assert respuesta.status_code == 200
    assert respuesta.json()["estado"] == "recibido"

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["en_pedido"] == 0
    assert saldo["stock_disponible"] == 20


def test_llegada_parcial_de_pedido(cliente_api, encabezados, producto, proveedor_id):
    pedido = cliente_api.post(
        "/pedidos",
        json={"sku": producto, "proveedor_id": str(proveedor_id), "cantidad_esperada": 20},
        headers=encabezados,
    ).json()

    respuesta = cliente_api.post(
        f"/pedidos/{pedido['id']}/confirmar-llegada",
        json={"cantidad_recibida": 12},
        headers=encabezados,
    )
    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    # Aunque llegó menos de lo esperado, el pedido queda cerrado igual — no
    # hay un estado intermedio de "parcialmente recibido" (comportamiento ya
    # existente desde la Fase 2, esto solo confirma que quedó documentado).
    assert cuerpo["estado"] == "recibido"
    assert cuerpo["cantidad_recibida"] == 12

    saldo = cliente_api.get(f"/productos/{producto}").json()["saldo"]
    assert saldo["en_pedido"] == 8
    assert saldo["stock_disponible"] == 12


def test_confirmar_llegada_pedido_inexistente_da_404(cliente_api, encabezados):
    respuesta = cliente_api.post(
        f"/pedidos/{uuid.uuid4()}/confirmar-llegada", json={}, headers=encabezados
    )
    assert respuesta.status_code == 404


def test_confirmar_llegada_pedido_ya_recibido_da_409(cliente_api, encabezados, producto, proveedor_id):
    pedido = cliente_api.post(
        "/pedidos",
        json={"sku": producto, "proveedor_id": str(proveedor_id), "cantidad_esperada": 20},
        headers=encabezados,
    ).json()
    cliente_api.post(f"/pedidos/{pedido['id']}/confirmar-llegada", json={}, headers=encabezados)

    respuesta = cliente_api.post(
        f"/pedidos/{pedido['id']}/confirmar-llegada", json={}, headers=encabezados
    )
    assert respuesta.status_code == 409
