-- Datos mínimos para desarrollo local. No ejecutar contra producción.

INSERT INTO usuarios (id, nombre, rol) VALUES
    ('11111111-1111-1111-1111-111111111111', 'Jefa Demo', 'jefa'),
    ('22222222-2222-2222-2222-222222222222', 'Cajero Demo', 'cajero');

INSERT INTO proveedores (id, nombre, contacto) VALUES
    ('33333333-3333-3333-3333-333333333333', 'Proveedor Demo', '555-0000');

INSERT INTO productos (sku, nombre, descripcion, categoria, precio, stock_minimo) VALUES
    ('DEMO-001', 'Producto de prueba', 'Producto para pruebas locales', 'general', 199.90, 3);

INSERT INTO movimientos_inventario (sku, tipo_movimiento, cantidad, usuario_id, origen) VALUES
    ('DEMO-001', 'AJUSTE', 10, '11111111-1111-1111-1111-111111111111', 'local');
