# Despliegue

El backend corre en un solo lugar (la nube, sobre Supabase Postgres). El
nodo que funciona sin internet es la PWA misma: guarda los datos en una
SQLite embebida en el navegador (vía PowerSync) y sincroniza al reconectar.
No hay una segunda instancia del backend corriendo en la tienda.

## Desarrollo local

### 1. Levantar Postgres

```bash
cd infra/docker
cp .env.example .env
docker compose up -d
```

Esto levanta un Postgres 16 en `localhost:5432`. Solo se usa para desarrollar
contra una base real sin depender de Supabase — en producción el backend
apunta directo al proyecto Supabase, no a este contenedor.

### 2. Aplicar las migraciones

```bash
cd packages/esquema-db
python3 -m venv .venv
.venv/bin/pip install -e .
DATABASE_URL="postgresql+psycopg://postgres:postgres@localhost:5432/sistema_cobro" \
  .venv/bin/alembic upgrade head
```

Datos de prueba opcionales:

```bash
docker exec -i sistema-cobro-postgres-local psql -U postgres -d sistema_cobro \
  < semillas/0001_datos_prueba.sql
```

### 3. Levantar la API (FastAPI)

```bash
cd apps/api
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
cp .env.example .env
.venv/bin/uvicorn src.main:app --reload --port 8000
```

Verificar: `curl http://localhost:8000/salud` debe responder `{"estado": "ok"}`.

### 4. Levantar la PWA

```bash
cd apps/web
npm install
cp .env.example .env
npm run dev
```

## Producción

1. Crear un proyecto en [supabase.com](https://supabase.com) (ver
   `infra/supabase/README.md`) y aplicar las migraciones de
   `packages/esquema-db` contra su `DATABASE_URL`.
2. Desplegar la API con esa `DATABASE_URL` y las credenciales
   `SUPABASE_URL` / `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY`.
3. Configurar PowerSync (Cloud o autoalojado) contra el mismo proyecto
   Supabase — ver `infra/powersync/README.md` para los pasos manuales
   (cuenta, publicación de replicación, Sync Streams).
4. La PWA usa `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` para Auth y
   `VITE_POWERSYNC_URL` para conectarse al servicio de sync.
5. Poner `TAREAS_PROGRAMADAS_ACTIVAS=true` en el `.env` de la API — sin
   esto los apartados vencidos nunca se liberan solos (el job que lo hace
   corre dentro del propio proceso de la API, apagado por default para no
   activarse en desarrollo/tests; ver `src/tareas_periodicas.py`).

## Pruebas

```bash
cd apps/api && .venv/bin/pytest
cd apps/web && npm run test
```
