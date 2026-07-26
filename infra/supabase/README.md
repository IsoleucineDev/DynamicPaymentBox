# Supabase (nodo cloud)

Este directorio queda como referencia de la configuración del proyecto Supabase
que actúa como fuente de verdad (Postgres administrado + Auth + Storage).

Pendiente de la Fase 0 (según lo acordado, se configura junto con el usuario):

1. Crear el proyecto en https://supabase.com.
2. Copiar `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY` y
   `SUPABASE_SERVICE_ROLE_KEY` al `.env` de `apps/api` (modo cloud).
3. Aplicar las migraciones de `packages/esquema-db` contra ese proyecto
   (mismo esquema que el nodo local).
4. Crear el bucket de Storage para fotos de producto (se define el nombre
   exacto cuando se implemente el módulo de catálogo).
5. Configurar las políticas de Row Level Security por rol (cajero / jefa) —
   esto se hace junto con el módulo de Roles y Permisos, no en la Fase 0.
