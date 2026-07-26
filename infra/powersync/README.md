# PowerSync (motor de sincronización)

PowerSync replica de Postgres (Supabase, la fuente de verdad) hacia una
SQLite embebida en cada PWA (vía WASM, en el navegador) — no sincroniza dos
servidores Postgres entre sí. El nodo que funciona sin internet es la PWA
misma; no hay un backend corriendo en la tienda. Ver `sync-rules.yaml` para
qué tablas se replican.

Estos pasos son manuales — necesitan credenciales de cuentas de terceros que
no puedo crear por ti.

## 1. Preparar el proyecto Supabase

Corre esto una vez contra la base del proyecto Supabase (SQL Editor del
dashboard, o `psql`):

```sql
-- La replicación lógica ya está habilitada por defecto en Supabase, no hace
-- falta activarla a mano como en un Postgres genérico.

CREATE ROLE powersync_role WITH REPLICATION BYPASSRLS LOGIN PASSWORD 'reemplaza-esto-por-una-contraseña-fuerte';
GRANT SELECT ON ALL TABLES IN SCHEMA public TO powersync_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO powersync_role;

-- El nombre "powersync" es obligatorio, PowerSync lo espera así.
CREATE PUBLICATION powersync FOR ALL TABLES;
```

Guarda la contraseña de `powersync_role` — la va a pedir el paso 2.

## 2. Crear la instancia de PowerSync

**Opción recomendada: PowerSync Cloud** (tiene capa gratuita, sin infraestructura que mantener):

1. Crear cuenta en [powersync.com](https://powersync.com).
2. Conectar el proyecto Supabase (la UI detecta la connection string).
3. En **Client Auth**, activar "Use Supabase Auth" — si el proyecto Supabase
   usa las llaves nuevas (asimétricas), no hace falta más; si usa las
   llaves legacy (HS256), pegar el "Supabase JWT Secret" del dashboard de
   Supabase.
4. Subir `sync-rules.yaml` (este archivo) desde el editor de Sync Streams.
5. Copiar la URL de la instancia a `VITE_POWERSYNC_URL` en `apps/web/.env`.

**Alternativa: autoalojado** (Docker, edición "Open" gratuita, sin dashboard):

```bash
npm install -g powersync
powersync init self-hosted
powersync docker configure --database postgres --storage postgres
```

El CLI arma un `docker-compose` con el servicio de PowerSync y su storage.
En `service.yaml`, la sección de auth queda:

```yaml
client_auth:
  supabase: true
  # o, si las llaves del proyecto son legacy (HS256):
  # supabase_jwt_secret: <el JWT secret de Supabase>
```

## 3. Variables de entorno de la PWA

En `apps/web/.env`:

```
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon key del proyecto>
VITE_POWERSYNC_URL=<URL de la instancia de PowerSync>
```

Sin `VITE_POWERSYNC_URL` la PWA sigue funcionando, solo no sincroniza (ver
`apps/web/src/sync/powersync.ts`).

## Nota sobre WAL en proyectos Supabase inactivos

Si el proyecto Supabase queda idle, el WAL puede crecer mucho. Si eso pasa:

```bash
supabase postgres-config update --config max_wal_size=1GB
supabase postgres-config update --config max_slot_wal_keep_size=1GB
```
