-- Pool Mueblería (Dara) · instalación en Supabase
-- ARCHIVO GENERADO por scripts/generar_supabase.sh a partir de db/ y supabase/.
-- No lo edites a mano: cambia los originales y vuelve a generarlo.
--
-- Uso (ver README, sección "Supabase"):
--   psql "$SUPABASE_URL" -v app_password='...' -f supabase/instalar_supabase.sql
--
-- Todo corre en una sola transacción: si algo falla, no queda nada a medias.
\set ON_ERROR_STOP on

\if :{?app_password}
\else
    \echo 'Falta la contraseña de pool_app:  -v app_password=...'
    \quit
\endif

BEGIN;

-- En Supabase, pgcrypto vive en el esquema "extensions"
SET LOCAL search_path = public, extensions;
