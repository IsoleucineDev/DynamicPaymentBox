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
  emite Supabase Auth (`Authorization: Bearer <token>`, firma asimétrica
  ES256 contra el JWKS del proyecto — ver `src/api/dependencias.py`) en
  vez de confiar en un header sin firmar. Crear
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
- **Fase 8** — Refinamientos acumulados de las Fases 4 y 6: cálculo de
  cambio para pagos en efectivo (`Carrito.tsx`), recibo imprimible tras
  cobrar (`ReciboVenta.tsx`, con estilos `@media print` dedicados en
  `index.css`), tests de componentes React con Testing Library + jsdom
  (`Carrito`, `PantallaPos`, `FormularioApartado`/`PantallaApartados`,
  `FormularioPedido`/`PantallaPedidos`), y llegada parcial de pedidos
  (nueva columna `cantidad_recibida` en `pedidos_proveedor`, migración
  `0005`). Escribir estos tests encontró y corrigió dos bugs reales de
  accesibilidad preexistentes: varias etiquetas de formulario no estaban
  asociadas a su input (`htmlFor`/`id`) en `Carrito.tsx`,
  `FormularioApartado.tsx` y `FormularioPedido.tsx`.
- **Fase 9** — job programado que vence apartados con `fecha_limite` pasada
  (libera el stock reservado), sin que un cajero tenga que hacerlo a mano.
  Corre dentro del propio proceso de la API (`AsyncIOScheduler`, ver
  `src/tareas_periodicas.py`), apagado por default
  (`TAREAS_PROGRAMADAS_ACTIVAS=false`) para no activarse en desarrollo ni
  en tests — se prende en producción. Los movimientos que genera se
  atribuyen a un usuario "Sistema" con UUID fijo, sembrado automáticamente
  por la migración `0006` (sin paso manual, a diferencia de las cuentas de
  Supabase/PowerSync).
- **Fase 10** — módulo de Tareas: la jefa asigna pendientes (operativos o
  de inventario, opcionalmente ligados a un producto) a un empleado con
  fecha límite; cada quien ve y completa las suyas, la jefa además tiene
  un toggle para ver las de todo el equipo. Crear/asignar es jefa-only
  (`POST /tareas`, igual que productos/ajustes/conflictos desde la Fase
  5); completar está abierto a cualquier activo. La tabla `tareas` y su
  Sync Stream ya existían desde la Fase 0/3 sin nada construido encima —
  esta fase es puramente backend + UI nuevos, sin migración.

### Pendientes / límites conocidos

- Sin verificación manual en un navegador real (bloqueado por falta de
  herramienta en el entorno de desarrollo al momento de escribir esto).
- Falta crear la cuenta real de Supabase/PowerSync para probar el
  sync offline de punta a punta — ver `docs/despliegue.md`.
- **Confirmar la llegada de un pedido con menos cantidad de la esperada
  cierra el pedido igual** — no existe un estado "parcialmente recibido"
  (comportamiento del dominio desde la Fase 2). La UI lo permite pero avisa
  con un mensaje visible cuando la cantidad ingresada es menor a la
  esperada.
- **Reintentos de liquidar/cancelar/confirmar-llegada no son perfectamente
  idempotentes** — un `PATCH` de PowerSync solo lleva las columnas que
  cambiaron, no un id de operación para des-duplicar contra el reintento.
  Si la respuesta se pierde después de que el servidor ya aplicó el
  cambio, puede quedar un conflicto pendiente registrado aunque la acción
  sí haya funcionado.
- **"Vencer apartado" no tiene botón** — es una transición pensada para un
  job programado (Fase 9), no una acción de caja.

Ver [`docs/despliegue.md`](docs/despliegue.md) para instrucciones de cómo
levantar cada pieza.

## PWA responsive (web, Android e iOS)

### Ejecutar localmente

```bash
cd apps/web
npm install
npm run dev
```

### Build y prueba de PWA

```bash
cd apps/web
npm run build
npm run preview
```

En `preview` valida que:

- exista `/manifest.webmanifest`,
- se sirva `sw.js` en producción,
- y que `/offline.html` aparezca al cortar red y recargar.

### Instalación

- **Android (Chrome):** abrir la app en HTTPS, menú del navegador → **Instalar app**.
- **iOS (Safari):** abrir la app en HTTPS, botón **Compartir** → **Añadir a pantalla de inicio**.

### Nota de HTTPS para producción

La instalación real de PWA en Android/iOS requiere HTTPS (o `localhost` en desarrollo).

### Checklist rápido de validación

- [ ] Header, tabs, formularios y listas se adaptan en ~320px, tablet y desktop sin overflow horizontal.
- [ ] Catálogo POS, carrito y acciones de apartados/pedidos/tareas son utilizables en móvil.
- [ ] `manifest.webmanifest` válido (name, short_name, start_url, display, theme/background, icons).
- [ ] Service worker registrado solo en build de producción y cacheando shell/estáticos.
- [ ] Fallback offline funcional (`/offline.html`) al no tener conexión.
- [ ] Instalación verificada en Android (prompt) y iOS (A2HS en Safari).
