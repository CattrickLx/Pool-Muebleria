-- ---------- Cierra la API pública de Supabase ----------
-- Supabase publica en internet (API REST y GraphQL) todo lo que está en el esquema
-- "public" para sus roles "anon" (cualquiera con la clave pública) y "authenticated".
-- Mientras la página no use Supabase Auth, nadie debe entrar por ahí: se quitan
-- todos sus permisos, también para lo que se cree después.
DO $$
DECLARE
    r text;
BEGIN
    FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM %I', r);
            EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
            EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM %I', r);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', r);
            EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', r);
        END IF;
    END LOOP;
END $$;

-- Funciones auxiliares: por defecto cualquiera podía ejecutarlas
REVOKE EXECUTE ON FUNCTION es_admin(bigint), sumar_dias_habiles(date, integer), pagado_neto(bigint) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION es_admin(bigint), sumar_dias_habiles(date, integer), pagado_neto(bigint) TO pool_app;

-- ---------- Seguridad por filas (RLS) ----------
-- Se activa en todas las tablas con una sola regla: pool_app puede trabajar con
-- todas las filas (sus permisos ya los limitan los GRANT de arriba) y nadie más.
-- Cuando la página use Supabase Auth, estas reglas se cambian por unas por usuario
-- (por ejemplo: "cada cliente solo ve sus pedidos").
DO $$
DECLARE
    t text;
BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('DROP POLICY IF EXISTS pool_app_acceso ON public.%I', t);
        EXECUTE format('CREATE POLICY pool_app_acceso ON public.%I TO pool_app USING (true) WITH CHECK (true)', t);
    END LOOP;
END $$;

COMMIT;

\echo
\echo 'Instalación terminada. Ahora corre las pruebas (README, sección "Supabase").'
