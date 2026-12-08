-- Convierte en administrador a una persona que YA se registró en la página.
-- Uso (desde la carpeta pool-muebleria-db):
--   podman run --rm -i docker.io/library/postgres:16 psql "$SUPABASE_URL" -v correo='tu-correo@gmail.com' < supabase/hacer_admin.sql
-- Si responde "(0 rows)", ese correo todavía no tiene cuenta: regístrate primero en la página.
\set ON_ERROR_STOP on

\if :{?correo}
\else
    \echo 'Falta el correo:  -v correo=tu-correo@gmail.com'
    \quit
\endif

UPDATE usuario SET rol = 'admin'
WHERE lower(correo) = lower(:'correo')
RETURNING id, nombre, correo, rol;
