# Manual de instalación y uso — Sistema de Cobro

Este manual cubre dos cosas distintas:

- **Parte 1 — Instalación**: para quien va a poner el sistema a funcionar
  (requiere crear cuentas y correr comandos en una terminal).
- **Parte 2 — Uso diario**: para la jefa y los cajeros que van a operar la
  caja día a día, sin necesidad de tocar código ni terminales.

Si tú ya tienes el sistema instalado y solo quieres aprender a usarlo, ve
directo a la [Parte 2](#parte-2--uso-diario).

---

## Parte 1 — Instalación

### Qué se necesita antes de empezar

El sistema tiene tres piezas que viven en la nube (no en la tienda):

1. **Un proyecto de [Supabase](https://supabase.com)** — la base de datos
   (Postgres) y el inicio de sesión de los usuarios.
2. **Una instancia de [PowerSync](https://powersync.com)** — es lo que
   permite que la caja siga vendiendo aunque se caiga el internet, y que
   luego se ponga al día sola cuando regresa la conexión.
3. **La API (backend)** — corre en un solo lugar, en algún servicio de
   hosting (Railway, Render, Fly.io, un VPS, etc.). No corre dentro de la
   tienda.

La PWA (la pantalla que usan la jefa y los cajeros) se abre desde cualquier
navegador — Chrome, en una computadora, tablet o celular — y se puede
instalar como app (ver [Instalar la PWA](#instalar-la-pwa-en-un-dispositivo)
más abajo). No requiere instalación tradicional tipo "setup.exe".

### 1. Crear el proyecto de Supabase

1. Crear cuenta/proyecto en [supabase.com](https://supabase.com).
2. Del dashboard del proyecto (**Project Settings → API**), copiar:
   - `Project URL` → esto es `SUPABASE_URL`.
   - `anon public key` → `SUPABASE_ANON_KEY`.
   - `service_role key` → `SUPABASE_SERVICE_ROLE_KEY` (es secreta, solo la
     usa el backend, nunca la PWA).
   - En **JWT Settings**, la URL del JWKS (normalmente
     `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`) → `SUPABASE_JWKS_URL`.
3. Aplicar las migraciones de base de datos contra ese proyecto (las trae
   `packages/esquema-db` del repositorio, vía Alembic) — este paso lo hace
   quien despliega el sistema, con la `DATABASE_URL` del proyecto Supabase.
4. Dar de alta a los usuarios reales (jefa y cajeros) en **Authentication**
   del dashboard de Supabase, con su email y contraseña. El sistema no
   tiene pantalla de "crear cuenta" — las cuentas se crean desde ahí.
   Después de crear la cuenta en Supabase Auth, también hay que insertar
   al usuario en la tabla `usuarios` del proyecto (con su rol: `jefa` o
   `cajero`) para que el sistema lo reconozca — quien despliega el sistema
   puede hacerlo por ti la primera vez.

Ver `infra/supabase/README.md` en el repositorio para el detalle completo.

### 2. Configurar PowerSync

Opción recomendada — PowerSync Cloud (tiene capa gratuita):

1. Crear cuenta en [powersync.com](https://powersync.com) y conectar el
   proyecto Supabase (la propia interfaz detecta la conexión).
2. En **Client Auth**, activar "Use Supabase Auth".
3. Subir el archivo `infra/powersync/sync-rules.yaml` del repositorio desde
   el editor de Sync Streams — define qué datos se sincronizan a cada
   dispositivo.
4. Copiar la URL de la instancia que te da PowerSync.

El detalle completo, incluyendo la preparación que hay que correr una vez
en el Postgres de Supabase (crear el rol de replicación), está en
`infra/powersync/README.md`.

### 3. Desplegar la API (backend)

La API es un servicio de Python (FastAPI) que corre en un solo lugar.
Necesita estas variables de entorno (ver `apps/api/.env.example`):

| Variable | De dónde sale |
|---|---|
| `DATABASE_URL` | Connection string de Postgres del proyecto Supabase |
| `SUPABASE_URL` | Paso 1 |
| `SUPABASE_ANON_KEY` | Paso 1 |
| `SUPABASE_SERVICE_ROLE_KEY` | Paso 1 |
| `SUPABASE_JWKS_URL` | Paso 1 |
| `PUERTO` | Puerto donde corre la API (ej. `8000`) |
| `TAREAS_PROGRAMADAS_ACTIVAS` | **Poner en `true` en producción** — si se deja en `false`, los apartados vencidos nunca se liberan solos |
| `INTERVALO_HORAS_VENCER_APARTADOS` | Cada cuántas horas corre esa revisión (ej. `24`) |

Quien despliega el sistema decide dónde corre este servicio (Railway,
Render, Fly.io, un VPS propio, etc.) — el repositorio no incluye
configuración de un proveedor específico. El comando para levantarlo es
`uvicorn src.main:app` dentro de `apps/api`.

### 4. Desplegar la PWA

La PWA (`apps/web`) es un sitio estático — se compila con `npm run build` y
el resultado (`dist/`) se puede servir desde cualquier hosting de sitios
estáticos (Vercel, Netlify, Cloudflare Pages, el mismo servidor de la API,
etc.). Necesita estas variables de entorno al compilar (ver
`apps/web/.env.example`):

| Variable | De dónde sale |
|---|---|
| `VITE_API_URL` | URL pública de la API del paso 3 |
| `VITE_SUPABASE_URL` | Paso 1 |
| `VITE_SUPABASE_ANON_KEY` | Paso 1 |
| `VITE_POWERSYNC_URL` | Paso 2 — sin esto la PWA funciona pero **no sincroniza** |

### 5. Cargar el catálogo de productos

**Importante:** hoy no existe una pantalla en la PWA para dar de alta
productos — hay que crearlos llamando directo a la API (jefa-only, requiere
el token de sesión de un usuario con rol `jefa`). Ejemplo:

```bash
curl -X POST https://<url-de-la-api>/productos \
  -H "Authorization: Bearer <token-de-la-jefa>" \
  -H "Content-Type: application/json" \
  -d '{
    "sku": "PLAYERA-M-AZUL",
    "nombre": "Playera manga corta azul, talla M",
    "precio": "199.90",
    "categoria": "Ropa",
    "stock_minimo": 5
  }'
```

Campos: `sku` y `nombre` (obligatorios), `precio` (obligatorio),
`descripcion`, `categoria`, `foto_url` y `stock_minimo` (opcionales,
`stock_minimo` por default es `0`). Quien despliega el sistema puede cargar
el catálogo inicial por ti, o dejarte un script/hoja para hacerlo en lote.

Los ajustes manuales de inventario (por ejemplo, corregir un conteo físico)
también son jefa-only y, por ahora, solo vía API (`POST
/inventario/ajustes` con `sku` y `cantidad`) — no hay pantalla para esto
tampoco. Ver [Pendientes conocidos](#pendientes-conocidos-de-esta-versión).

### Instalar la PWA en un dispositivo

En Chrome (Android/desktop) o Safari (iOS), al abrir la URL de la PWA
aparece la opción "Instalar app" / "Agregar a pantalla de inicio". Queda
como un ícono normal, y sigue funcionando sin internet una vez instalada.

### Verificar que todo quedó bien conectado

1. Abrir la URL de la PWA y hacer login con un usuario real.
2. En el encabezado, junto al título "Sistema de Cobro", debe verse un
   punto **verde** — significa que está conectada a la nube y sincronizando
   (ver [Ver la conexión a la nube](#ver-la-conexión-a-la-nube)).
3. Ir a "Vender": si el catálogo de productos aparece, la sincronización
   inicial (Supabase → PowerSync → PWA) está funcionando de punta a punta.

---

## Parte 2 — Uso diario

### Entrar al sistema

Al abrir la app pide **correo y contraseña** — es la misma cuenta que se
dio de alta en Supabase Auth durante la instalación. No hay registro
abierto ni "olvidé mi contraseña" dentro de la app todavía; para eso hay
que pedirle a quien administra el proyecto Supabase.

### Los dos roles

| | Cajero | Jefa |
|---|---|---|
| Vender, apartar, pedir a proveedor | ✅ | ✅ |
| Completar tareas asignadas | ✅ | ✅ |
| Ver pestaña **Reportes** | ❌ | ✅ |
| Crear y asignar **Tareas** | ❌ | ✅ |
| Ver tareas de todo el equipo | ❌ | ✅ (toggle) |
| Dar de alta productos, ajustar inventario a mano | ❌ | ✅ (solo por API, ver arriba) |

El rol se ve junto al correo del usuario, arriba a la derecha.

### Ver la conexión a la nube

Junto al título **"Sistema de Cobro"**, en la esquina superior izquierda,
hay un punto de color:

- 🟢 **Verde** = conectado, sincronizando con la nube en tiempo real.
- ⚪ **Gris** = sin conexión — el sistema **sigue funcionando normal**
  (vender, apartar, hacer pedidos), todo se guarda en el dispositivo y se
  sube solo en cuanto vuelve el internet. No hay que hacer nada manual.

Pasar el mouse (o mantener presionado en pantalla táctil) sobre el punto
muestra el mensaje exacto. Hoy no hay una pantalla dedicada de "estado de
sincronización" con más detalle que ese punto — es la única señal visual,
ver [Pendientes conocidos](#pendientes-conocidos-de-esta-versión).

### Pestaña "Vender" (POS)

1. Buscar el producto por nombre o SKU, o tocarlo directo de la cuadrícula.
   Cada producto muestra cuántas piezas hay disponibles (verde = stock
   normal, amarillo = por debajo del mínimo, rojo = agotado — no se puede
   agregar al carrito si está en rojo).
2. Ajustar cantidades o quitar artículos en el carrito, a la derecha.
3. Elegir método de pago: **Efectivo, Tarjeta o Transferencia**.
   - Con efectivo, capturar el monto recibido — el sistema calcula el
     cambio (o cuánto falta) automáticamente.
4. Tocar **"Cobrar $..."**. Se genera el ticket y aparece un recibo
   imprimible en pantalla.

### Pestaña "Apartados"

Para cuando un cliente deja un anticipo y se lleva el producto después.

1. **"+ Nuevo apartado"**: elegir producto y cantidad, buscar al cliente
   por nombre (si no existe, se da de alta ahí mismo sin salir del
   formulario), capturar el anticipo y la fecha límite.
2. La lista muestra los apartados activos por default (casilla "Ver
   todos" para ver liquidados/cancelados/vencidos también).
3. Cuando el cliente viene por su producto: **"Liquidar"** (pagó el resto)
   o **"Cancelar"** (ya no lo quiere — libera el stock reservado).
4. Un apartado que pasa su fecha límite sin liquidarse se marca **"Vencido"**
   solo, automáticamente (no hay botón para esto — es un proceso que corre
   en el servidor).

### Pestaña "Pedidos"

Para pedidos hechos a un proveedor.

1. **"+ Nuevo pedido"**: producto, proveedor (con alta rápida igual que en
   Apartados si no existe), cantidad esperada y fecha estimada de llegada.
2. Cuando llega la mercancía: capturar la cantidad realmente recibida y
   tocar **"Confirmar llegada"**.
   - ⚠️ Si la cantidad recibida es menor a la esperada, el sistema avisa
     pero **cierra el pedido igual** — no queda un pendiente por el
     faltante. Si falta mercancía, hay que levantar un pedido nuevo por la
     diferencia.

### Pestaña "Tareas"

Pendientes que la jefa asigna a un empleado, con fecha límite. Pueden ser
"operativas" (una tarea cualquiera) o "de inventario" (opcionalmente
ligadas a un producto específico, por ejemplo "recontar playeras talla M").

- **Cualquier usuario** ve sus propias tareas pendientes y las marca
  **"Completar"** cuando terminan.
- **Solo la jefa** ve el botón **"+ Nueva tarea"** (elige a quién
  asignarla, tipo, descripción, fecha límite y opcionalmente un producto) y
  el checkbox **"Ver de todo el equipo"** para revisar las de todos, no
  solo las propias.

### Pestaña "Reportes" (solo jefa)

- **Ventas de hoy**: total del día y desglose por método de pago
  (efectivo/tarjeta/transferencia), más la lista de tickets del día con
  hora y monto.
- **Inventario bajo mínimo**: productos cuyo stock disponible ya llegó o
  cayó por debajo del mínimo configurado para ese SKU — para saber qué
  reponer.

Es de solo lectura: no hay botones de acción en esta pantalla.

---

## Pendientes conocidos de esta versión

Para que no tomen a nadie por sorpresa al usar el sistema:

- **No hay pantalla para dar de alta productos ni para ajustar inventario a
  mano** — hoy se hace por API (ver [Cargar el catálogo](#5-cargar-el-catálogo-de-productos)).
- **No hay pantalla para resolver conflictos de sincronización** — existen
  en el backend (`POST /conflictos/{id}/resolver`, jefa-only) pero no hay
  botón en la PWA todavía. En la práctica es poco frecuente: solo pasa
  cuando dos dispositivos intentan la misma operación en conflicto mientras
  ambos estaban sin internet.
- **Un pedido con menos mercancía de la esperada se cierra igual** — no hay
  estado "parcialmente recibido" (ver arriba, pestaña Pedidos).
- **El punto verde/gris es la única señal de sincronización** — no hay
  indicador de "sincronizando ahora" ni lista de qué falta por subir.
- **No hay "olvidé mi contraseña" dentro de la app** — se resuelve desde el
  dashboard de Supabase Auth.
- La conexión real de PowerSync/Supabase para probar la sincronización
  offline de punta a punta requiere las cuentas reales de esos servicios
  (Parte 1) — sin eso, la app funciona pero no sincroniza entre
  dispositivos.

Para el detalle técnico completo de cada fase de desarrollo, ver el
[`README.md`](../README.md) del repositorio.
