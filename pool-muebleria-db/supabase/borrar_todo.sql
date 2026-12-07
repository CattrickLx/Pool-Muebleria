-- Pool Mueblería (Dara) · BORRA toda la base del proyecto en Supabase
-- Úsalo solo para reinstalar desde cero. Se pierden TODOS los datos.
-- No toca lo propio de Supabase (auth, storage, etc.), solo lo que creó instalar_supabase.sql.
\set ON_ERROR_STOP on
BEGIN;

DROP VIEW IF EXISTS v_pedido_detalle, v_mis_pedidos, v_carrito, v_producto_opciones, v_catalogo,
                    v_cancelacion_estimada, v_cola_produccion, v_control_anticipos CASCADE;

DROP TABLE IF EXISTS cancelacion, politica_cancelacion, pedido_historial, pago, metodo_pago,
                     pedido_item_opcion, pedido_item, pedido, carrito_item_opcion, carrito_item,
                     direccion, usuario, variante_opcion, variante, producto_opcion, opcion,
                     grupo_opcion, producto_imagen, producto, color, material, categoria CASCADE;

DROP SEQUENCE IF EXISTS pedido_folio_seq;

DROP FUNCTION IF EXISTS
    crear_pedido(bigint, plan_pago, bigint, numeric),
    registrar_pago(bigint, tipo_pago, numeric, text, text, text),
    confirmar_pago(bigint, bigint), rechazar_pago(bigint, bigint),
    avanzar_produccion(bigint, bigint), entregar_pedido(bigint, bigint),
    cancelar_pedido(bigint, bigint, text),
    es_admin(bigint), sumar_dias_habiles(date, integer), pagado_neto(bigint);

DROP TYPE IF EXISTS rol_usuario, plan_pago, estado_pedido, estado_produccion, tipo_pago, estado_pago;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pool_app') THEN
        EXECUTE 'DROP OWNED BY pool_app';
        EXECUTE 'DROP ROLE pool_app';
    END IF;
END $$;

COMMIT;
\echo 'Base del proyecto borrada. Puedes volver a correr instalar_supabase.sql.'
