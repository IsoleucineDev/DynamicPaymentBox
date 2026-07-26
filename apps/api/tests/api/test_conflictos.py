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

    listado = cliente_api.get("/conflictos", headers=encabezados).json()
    assert any(c["id"] == conflicto["id"] for c in listado)


def test_resolver_conflicto_lo_saca_del_listado_de_pendientes(cliente_api, encabezados, encabezados_jefa):
    conflicto = cliente_api.post(
        "/conflictos",
        json={"tabla": "apartados", "operacion": "PUT", "motivo": "conflicto de prueba"},
        headers=encabezados,
    ).json()

    respuesta = cliente_api.post(f"/conflictos/{conflicto['id']}/resolver", headers=encabezados_jefa)
    assert respuesta.status_code == 204

    pendientes = cliente_api.get(
        "/conflictos", params={"solo_pendientes": True}, headers=encabezados
    ).json()
    assert all(c["id"] != conflicto["id"] for c in pendientes)

    todos = cliente_api.get(
        "/conflictos", params={"solo_pendientes": False}, headers=encabezados
    ).json()
    assert any(c["id"] == conflicto["id"] and c["resuelto"] for c in todos)


def test_resolver_conflicto_inexistente_da_404(cliente_api, encabezados_jefa):
    respuesta = cliente_api.post(f"/conflictos/{uuid.uuid4()}/resolver", headers=encabezados_jefa)
    assert respuesta.status_code == 404


def test_resolver_conflicto_con_rol_cajero_da_403(cliente_api, encabezados):
    conflicto = cliente_api.post(
        "/conflictos",
        json={"tabla": "apartados", "operacion": "PUT", "motivo": "conflicto de prueba"},
        headers=encabezados,
    ).json()

    respuesta = cliente_api.post(f"/conflictos/{conflicto['id']}/resolver", headers=encabezados)
    assert respuesta.status_code == 403
