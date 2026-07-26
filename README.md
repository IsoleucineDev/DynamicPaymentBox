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
- **Fase 6** — PWA: pantallas de Apartados y Pedidos a proveedor (el
  dominio y la API existían desde la Fase 2, pero no tenían interfaz). Se
  agregaron también `/clientes` y `/proveedores` (no existían) con alta
  rápida integrada al flujo — buscas por nombre en la lista local y, si no
  existe, lo das de alta ahí mismo sin salir del formulario. La app ahora
  tiene navegación por pestañas (Vender / Apartados / Pedidos) en un
  encabezado compartido (`componentes/EncabezadoApp.tsx`). Crear un
  apartado/pedido sigue el mismo patrón local-first que el checkout
  (escribe en SQLite, PowerSync sube solo); liquidar/cancelar un apartado y
  confirmar la llegada de un pedido solo actualizan el estado localmente —
  el movimiento de inventario lo genera el servidor y llega por sync.
- **Fase 7** — PWA: pantalla de Reportes, exclusiva para el rol `jefa` (la
  pestaña ni siquiera aparece para un cajero). Ventas del día con total y
  desglose por método de pago, e inventario por debajo de su stock mínimo.
  Es una fase de solo lectura — todo sale de tablas que ya estaban
  replicadas localmente, sin endpoint ni migración nueva. `App.tsx` resetea
  la pestaña activa a "Vender" cada vez que cambia el usuario logueado, para
  que un cajero que entra después de la jefa en el mismo dispositivo no
  herede una pantalla que no le corresponde.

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

### Límites conocidos (Fase 6)

- **Confirmar llegada de un pedido siempre es por la cantidad completa** —
  el dominio sí soporta llegadas parciales (`cantidadRecibida`), pero la UI
  no tiene un campo para eso todavía: la escritura local solo puede hacer
  un `UPDATE` de `estado` (lo único que un `PATCH` de PowerSync puede
  llevar), y `pedidos_proveedor` no tiene una columna para guardar una
  cantidad parcial antes de subir el cambio. Se puede agregar más adelante
  si hace falta, con una columna nueva para eso.
- **Reintentos de liquidar/cancelar/confirmar-llegada no son perfectamente
  idempotentes** — mismo motivo: un `PATCH` no lleva un id de operación
  para des-duplicar contra el reintento. Si la respuesta se pierde después
  de que el servidor ya aplicó el cambio, puede quedar un conflicto
  pendiente registrado aunque la acción sí haya funcionado.
- **Sin tests de componentes React** para `PantallaApartados`/`PantallaPedidos`
  y sus formularios — mismo hueco ya anotado para `PantallaPos` en la Fase 4.
- **"Vencer apartado" no tiene botón** — es una transición pensada para un
  job programado (Fase 9), no una acción de caja.

Ver [`docs/despliegue.md`](docs/despliegue.md) para instrucciones de cómo
levantar cada pieza.
