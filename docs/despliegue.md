# Despliegue

## Modo local (PC de la tienda)

### 1. Levantar Postgres local

```bash
cd infra/docker
cp .env.example .env
docker compose up -d
```

Esto levanta un Postgres 16 en `localhost:5432` con `wal_level=logical`
(necesario más adelante para el motor de sincronización de la Fase 3).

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
cp .env.example .env   # MODO=local por defecto, DATABASE_URL ya apunta al Postgres local
.venv/bin/uvicorn src.main:app --reload --port 8000
```

Verificar: `curl http://localhost:8000/salud` debe responder
`{"estado": "ok", "modo": "local"}`.

### 4. Levantar la PWA

```bash
cd apps/web
npm install
cp .env.example .env
npm run dev
```

## Modo cloud (servidor remoto / Supabase)

1. Crear un proyecto en [supabase.com](https://supabase.com) (ver
   `infra/supabase/README.md`).
2. Aplicar las mismas migraciones de `packages/esquema-db` contra la
   `DATABASE_URL` del proyecto Supabase (el mismo comando del paso 2 de
   arriba, cambiando la cadena de conexión).
3. Levantar la API con `MODO=cloud` y `DATABASE_URL`, `SUPABASE_URL`,
   `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` apuntando al proyecto.
4. La PWA usa las mismas variables `VITE_SUPABASE_URL` /
   `VITE_SUPABASE_ANON_KEY` para conectarse directamente a Supabase Auth.

## Pruebas

```bash
cd apps/api && .venv/bin/pytest
```
