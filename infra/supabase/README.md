# Supabase (nodo cloud)

Este directorio queda como referencia de la configuración del proyecto Supabase
que actúa como fuente de verdad (Postgres administrado + Auth + Storage).

Pendiente de la Fase 0 (según lo acordado, se configura junto con el usuario):

1. Crear el proyecto en https://supabase.com.
2. Copiar `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` y `SUPABASE_JWKS_URL` (Project Settings →
   API → JWT Settings — normalmente `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`)
   al `.env` de `apps/api` (modo cloud). Los proyectos nuevos de Supabase
   firman con llaves asimétricas (ES256) en vez del "JWT Secret" HS256
   legacy, así que el backend verifica contra el JWKS — ver
   `src/api/dependencias.py`. PowerSync (`infra/powersync/README.md`) ya
   detecta esto solo, no necesita configuración extra en ese caso.
3. Aplicar las migraciones de `packages/esquema-db` contra ese proyecto
   (mismo esquema que el nodo local).
4. Crear el bucket de Storage para fotos de producto (se define el nombre
   exacto cuando se implemente el módulo de catálogo).

RLS ya no es un paso manual: la migración 0004 (`packages/esquema-db`)
habilita Row Level Security sin políticas en todas las tablas de negocio,
así que `alembic upgrade head` la deja aplicada igual que en local. Eso
bloquea el acceso directo vía la API REST autogenerada de Supabase
(PostgREST) con la llave anon/authenticated — no afecta al backend (usa un
rol con `BYPASSRLS`) ni a PowerSync (replica por WAL lógico). No hay
políticas por rol porque nada en esta app llama a PostgREST directo con el
JWT de un usuario: todo pasa por la API de FastAPI o por la replicación de
PowerSync. Si eso cambia en el futuro (ej. un cliente hablando con
Supabase directo), ahí sí hace falta escribir políticas granulares.
