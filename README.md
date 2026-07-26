# Sistema de Cobro

Sistema de Punto de Venta (POS) y gestión de negocio para tienda física, con
operación local-first: la caja debe poder seguir vendiendo sin internet y
sincronizar al reconectar.

## Estructura del monorepo

```
apps/
  api/            Backend FastAPI (Python) — corre en modo cloud y modo local
  web/            PWA React + Vite + TS + Tailwind — un solo código para todos los roles
packages/
  esquema-db/     Migraciones de Postgres versionadas (Alembic), compartidas cloud/local
infra/
  docker/         docker-compose del Postgres local
  supabase/       Notas de configuración del proyecto Supabase (nodo cloud)
  powersync/      Configuración del motor de sincronización (Fase 3)
docs/
  despliegue.md   Cómo levantar el proyecto en modo local y modo cloud
```

## Estado actual

Fase 0 completada: estructura del monorepo, esquema inicial de base de datos
(catálogo de productos, ledger de movimientos de inventario, apartados,
pedidos a proveedor, tareas), y los tres entornos (API, PWA, Postgres local)
arrancan y se verificaron de punta a punta.

Ver [`docs/despliegue.md`](docs/despliegue.md) para instrucciones de cómo
levantar cada pieza.
