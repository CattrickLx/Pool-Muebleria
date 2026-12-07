-- ---------- Usuario de la aplicación (equivale a db/04_roles.sh) ----------
-- No es dueño de las tablas: no puede cambiar el esquema ni borrar pedidos o pagos.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pool_app') THEN
        CREATE ROLE pool_app LOGIN;
    END IF;
END $$;
ALTER ROLE pool_app PASSWORD :'app_password';

-- En Supabase el usuario "postgres" no es superusuario: se le da permiso de
-- actuar como pool_app para poder correr las pruebas (SET ROLE pool_app).
GRANT pool_app TO CURRENT_USER;

GRANT USAGE ON SCHEMA public TO pool_app;
GRANT SELECT, INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO pool_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO pool_app;

-- Solo se puede borrar lo que no es historia del negocio
GRANT DELETE ON carrito_item, carrito_item_opcion, direccion,
                producto_imagen, producto_opcion, variante, variante_opcion
      TO pool_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE ON TABLES TO pool_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE ON SEQUENCES TO pool_app;
