import uuid


def test_registrar_y_listar_conflicto(cliente_api, encabezados):
    respuesta = cliente_api.post(
        "/conflictos",
        json={
            "tabla": "movimientos_inventario",
            "operacion": "PUT",
            "datos": {"sku": "DEMO-001", "cantidad": 1},
            "motivo": "Stock insuficiente para DEMO-001: disponible 0, se pidieron 1.",
        },
        headers=encabezados,
    )
    assert respuesta.status_code == 201
    conflicto = respuesta.json()
    assert conflicto["resuelto"] is False
    assert conflicto["datos"] == {"sku": "DEMO-001", "cantidad": 1}

    listado = cliente_api.get("/conflictos").json()
    assert any(c["id"] == conflicto["id"] for c in listado)


def test_resolver_conflicto_lo_saca_del_listado_de_pendientes(cliente_api, encabezados):
    conflicto = cliente_api.post(
        "/conflictos",
        json={"tabla": "apartados", "operacion": "PUT", "motivo": "conflicto de prueba"},
        headers=encabezados,
    ).json()

    respuesta = cliente_api.post(f"/conflictos/{conflicto['id']}/resolver")
    assert respuesta.status_code == 204

    pendientes = cliente_api.get("/conflictos", params={"solo_pendientes": True}).json()
    assert all(c["id"] != conflicto["id"] for c in pendientes)

    todos = cliente_api.get("/conflictos", params={"solo_pendientes": False}).json()
    assert any(c["id"] == conflicto["id"] and c["resuelto"] for c in todos)


def test_resolver_conflicto_inexistente_da_404(cliente_api):
    respuesta = cliente_api.post(f"/conflictos/{uuid.uuid4()}/resolver")
    assert respuesta.status_code == 404
