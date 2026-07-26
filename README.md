# Sistema de Cobro

Sistema de Punto de Venta (POS) y gestión de negocio para tienda física, con
operación local-first: la caja debe poder seguir vendiendo sin internet y
sincronizar al reconectar.

## Estructura del monorepo

```
apps/
  api/            Backend FastAPI (Python) — corre en un solo lugar, en la nube
  web/            PWA React + Vite + TS + Tailwind — un solo código para todos los roles,
                  con SQLite embebida (PowerSync) para operar sin internet
packages/
  esquema-db/     Migraciones de Postgres versionadas (Alembic)
infra/
  docker/         docker-compose de Postgres, solo para desarrollo local
  supabase/       Notas de configuración del proyecto Supabase (fuente de verdad)
  powersync/      Sync Streams y guía de configuración del motor de sincronización
docs/
  despliegue.md   Cómo levantar el proyecto para desarrollo y producción
```

## Arquitectura

El backend corre en un solo lugar (la nube, sobre Supabase Postgres). El
nodo que sigue vendiendo sin internet es la PWA misma: PowerSync replica los
datos hacia una SQLite embebida en el navegador (WASM) y sincroniza al
reconectar. Las escrituras que se hacen offline pasan por un conector
personalizado que llama a la misma API de FastAPI (no escriben directo a
Postgres), para que la máquina de estados de inventario se siga validando
también en lo que se sincroniza después.

## Estado actual

- **Fase 0** — monorepo, esquema inicial de base de datos, scaffolds de API y PWA.
- **Fase 1** — máquina de estados de inventario (dominio puro, Python) con tests.
- **Fase 2** — endpoints de productos, ventas, apartados y pedidos sobre Postgres,
  con bloqueo por SKU para evitar sobreventa concurrente.
- **Fase 3** — motor de sincronización: SDK de PowerSync en la PWA, máquina de
  estados portada a TypeScript (para validar y calcular saldos offline),
  conector personalizado hacia la API, ids idempotentes de cliente↔servidor,
  registro de conflictos pendientes, y los Sync Streams que definen qué se
  replica. La conexión real a una instancia de PowerSync/Supabase requiere
  cuentas que no puedo crear por ti — ver `infra/powersync/README.md`.
- **Fase 4** — PWA: login (Supabase Auth) y la pantalla de POS de caja
  (buscar producto, armar el ticket, cobrar con efectivo/tarjeta/transferencia).
  Se agregó el concepto de "ticket de venta" (tabla `ventas` + `/ventas`
  rediseñado) que faltaba desde la Fase 2 para soportar varios artículos y
  método de pago en una sola venta. El checkout escribe directo en la SQLite
  local — PowerSync sube el ticket solo, sin que la UI llame a la API.
- **Fase 5** — Roles y Permisos: la API ya verifica de verdad el JWT que
  emite Supabase Auth (`Authorization: Bearer <token>`, HS256 con el JWT
  Secret del proyecto) en vez de confiar en un header sin firmar. Crear
  productos, hacer ajustes manuales de inventario y resolver conflictos de
  sync quedan restringidos al rol `jefa`; vender, apartar y hacer pedidos
  siguen abiertos a cualquier usuario activo. La PWA manda ese token en
  cada escritura que sube (`src/sync/conector.ts`) y muestra el rol del
  usuario logueado en el header del POS. RLS sin políticas (bloqueo por
  defecto) queda habilitado en todas las tablas vía migración (`0004`).

### Pendientes de refinamiento (Fase 4)

No bloquean el uso normal del POS, pero quedan anotados para retomarlos más
adelante:

- Sin tests de los componentes React del POS (`PantallaPos.tsx`,
  `Carrito.tsx`) — los tests actuales del frontend cubren solo el dominio
  puro (`maquinaEstados`, `saldos`), no la UI en sí.
- Sin verificación manual en un navegador real (bloqueado por falta de
  herramienta en el entorno de desarrollo al momento de escribir esto).
- Sin cálculo de "recibí $X, cambio $Y" para pagos en efectivo — el cobro
  siempre es por el monto exacto del ticket.
- Sin vista de recibo/ticket imprimible tras cobrar (solo un mensaje de
  confirmación en pantalla).

Además, ya conocido y diferido a propósito (no es de esta fase):

- Falta crear la cuenta real de Supabase/PowerSync para probar el
  sync offline de punta a punta — ver `docs/despliegue.md`.

Ver [`docs/despliegue.md`](docs/despliegue.md) para instrucciones de cómo
levantar cada pieza.
