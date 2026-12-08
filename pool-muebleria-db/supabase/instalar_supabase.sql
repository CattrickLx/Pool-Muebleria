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

-- ===================== db/01_esquema.sql =====================
-- Pool Mueblería (Dara) · esquema v2 · PostgreSQL 15+
-- Cambios sobre v1: catálogo de métodos de pago, comprobante de transferencia,
-- política de cancelación por etapa de producción y registro de cancelaciones.

CREATE TYPE rol_usuario       AS ENUM ('cliente', 'admin');
CREATE TYPE plan_pago         AS ENUM ('anticipo', 'pago_completo');
CREATE TYPE estado_pedido     AS ENUM ('pendiente_anticipo', 'en_produccion', 'listo_para_entrega', 'entregado', 'cancelado');
CREATE TYPE estado_produccion AS ENUM ('en_cola', 'en_fabricacion', 'terminado');
CREATE TYPE tipo_pago         AS ENUM ('anticipo', 'liquidacion', 'pago_completo', 'reembolso');
CREATE TYPE estado_pago       AS ENUM ('pendiente', 'confirmado', 'rechazado');

-- ---------- Catálogo ----------
CREATE TABLE categoria (
    id      smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  text NOT NULL UNIQUE,
    slug    text NOT NULL UNIQUE
);

CREATE TABLE material (
    id      smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  text NOT NULL UNIQUE
);

CREATE TABLE color (
    id      smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  text NOT NULL UNIQUE,
    hex     text NOT NULL CHECK (hex ~ '^#[0-9A-Fa-f]{6}$')
);

CREATE TABLE producto (
    id                   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    categoria_id         smallint NOT NULL REFERENCES categoria,
    nombre               text NOT NULL,
    slug                 text NOT NULL UNIQUE,
    descripcion          text,
    precio_base          numeric(10,2) NOT NULL CHECK (precio_base > 0),
    dias_produccion_min  smallint NOT NULL DEFAULT 15,
    dias_produccion_max  smallint NOT NULL DEFAULT 20,
    activo               boolean NOT NULL DEFAULT true,
    creado_en            timestamptz NOT NULL DEFAULT now(),
    CHECK (dias_produccion_min > 0 AND dias_produccion_max >= dias_produccion_min)
);

CREATE TABLE producto_imagen (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    producto_id  bigint NOT NULL REFERENCES producto ON DELETE CASCADE,
    url          text NOT NULL,
    orden        smallint NOT NULL DEFAULT 0,
    UNIQUE (producto_id, orden)
);

-- Configurador: grupos ("Tamaño", "Acabado") y sus opciones
CREATE TABLE grupo_opcion (
    id      smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre  text NOT NULL UNIQUE
);

CREATE TABLE opcion (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    grupo_id     smallint NOT NULL REFERENCES grupo_opcion,
    nombre       text NOT NULL,
    descripcion  text,
    material_id  smallint REFERENCES material,   -- alimentan los filtros del catálogo
    color_id     smallint REFERENCES color,
    UNIQUE (grupo_id, nombre),
    UNIQUE (id, grupo_id)
);

-- Qué opciones ofrece cada producto y cuánto suma cada una
CREATE TABLE producto_opcion (
    producto_id        bigint NOT NULL REFERENCES producto ON DELETE CASCADE,
    opcion_id          bigint NOT NULL,
    grupo_id           smallint NOT NULL,
    precio_extra       numeric(10,2) NOT NULL DEFAULT 0 CHECK (precio_extra >= 0),
    es_predeterminada  boolean NOT NULL DEFAULT false,
    activo             boolean NOT NULL DEFAULT true,
    PRIMARY KEY (producto_id, opcion_id),
    UNIQUE (producto_id, opcion_id, grupo_id),
    FOREIGN KEY (opcion_id, grupo_id) REFERENCES opcion (id, grupo_id)
);
-- Una sola opción "Incluido" por producto y grupo
CREATE UNIQUE INDEX producto_opcion_predeterminada_uq
    ON producto_opcion (producto_id, grupo_id) WHERE es_predeterminada;

-- Unidades terminadas en existencia ("Entrega inmediata")
CREATE TABLE variante (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    producto_id  bigint NOT NULL REFERENCES producto,
    sku          text NOT NULL UNIQUE,
    existencia   integer NOT NULL DEFAULT 0 CHECK (existencia >= 0),
    UNIQUE (id, producto_id)
);

CREATE TABLE variante_opcion (
    variante_id  bigint NOT NULL,
    producto_id  bigint NOT NULL,
    opcion_id    bigint NOT NULL,
    grupo_id     smallint NOT NULL,
    PRIMARY KEY (variante_id, grupo_id),
    FOREIGN KEY (variante_id, producto_id) REFERENCES variante (id, producto_id) ON DELETE CASCADE,
    FOREIGN KEY (producto_id, opcion_id, grupo_id) REFERENCES producto_opcion (producto_id, opcion_id, grupo_id)
);

-- ---------- Usuarios ----------
CREATE TABLE usuario (
    id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre              text NOT NULL,
    correo              text NOT NULL,
    password_hash       text NOT NULL,
    telefono            text CHECK (telefono ~ '^[0-9]{10}$'),
    fecha_nacimiento    date,
    rol                 rol_usuario NOT NULL DEFAULT 'cliente',
    acepto_terminos_en  timestamptz,
    activo              boolean NOT NULL DEFAULT true,
    creado_en           timestamptz NOT NULL DEFAULT now(),
    CHECK (rol <> 'cliente' OR (telefono IS NOT NULL AND fecha_nacimiento IS NOT NULL AND acepto_terminos_en IS NOT NULL))
);
CREATE UNIQUE INDEX usuario_correo_uq ON usuario (lower(correo));

CREATE TABLE direccion (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id     bigint NOT NULL REFERENCES usuario ON DELETE CASCADE,
    calle          text NOT NULL,
    numero_ext     text NOT NULL,
    numero_int     text,
    colonia        text NOT NULL,
    codigo_postal  text NOT NULL CHECK (codigo_postal ~ '^[0-9]{5}$'),
    municipio      text NOT NULL,
    estado         text NOT NULL DEFAULT 'Querétaro',
    referencias    text
);
CREATE INDEX direccion_usuario_idx ON direccion (usuario_id);

-- ---------- Carrito y "Tus selecciones" ----------
CREATE TABLE carrito_item (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id   bigint NOT NULL REFERENCES usuario ON DELETE CASCADE,
    producto_id  bigint NOT NULL REFERENCES producto,
    cantidad     smallint NOT NULL DEFAULT 1 CHECK (cantidad > 0),
    guardado     boolean NOT NULL DEFAULT false,   -- true = "Tus selecciones"
    creado_en    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, producto_id)
);
CREATE INDEX carrito_item_usuario_idx ON carrito_item (usuario_id);

CREATE TABLE carrito_item_opcion (
    carrito_item_id  bigint NOT NULL,
    producto_id      bigint NOT NULL,
    opcion_id        bigint NOT NULL,
    grupo_id         smallint NOT NULL,
    PRIMARY KEY (carrito_item_id, grupo_id),
    FOREIGN KEY (carrito_item_id, producto_id) REFERENCES carrito_item (id, producto_id) ON DELETE CASCADE,
    FOREIGN KEY (producto_id, opcion_id, grupo_id) REFERENCES producto_opcion (producto_id, opcion_id, grupo_id)
);

-- ---------- Pedidos ----------
CREATE SEQUENCE pedido_folio_seq;

CREATE TABLE pedido (
    id                      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    folio                   text NOT NULL UNIQUE DEFAULT 'PM-' || lpad(nextval('pedido_folio_seq')::text, 6, '0'),
    usuario_id              bigint NOT NULL REFERENCES usuario,
    estado                  estado_pedido NOT NULL DEFAULT 'pendiente_anticipo',
    plan                    plan_pago NOT NULL,
    porcentaje_anticipo     numeric(5,2) NOT NULL DEFAULT 80 CHECK (porcentaje_anticipo > 0 AND porcentaje_anticipo <= 100),
    subtotal                numeric(10,2) NOT NULL CHECK (subtotal >= 0),
    costo_envio             numeric(10,2) NOT NULL DEFAULT 0 CHECK (costo_envio >= 0),
    total                   numeric(10,2) GENERATED ALWAYS AS (subtotal + costo_envio) STORED,
    entrega_destinatario    text NOT NULL,     -- copia de la dirección al momento de comprar
    entrega_telefono        text NOT NULL,
    entrega_direccion       text NOT NULL,
    entrega_codigo_postal   text NOT NULL,
    fecha_entrega_estimada  date,
    entregado_en            timestamptz,
    creado_en               timestamptz NOT NULL DEFAULT now(),
    CHECK (plan <> 'pago_completo' OR porcentaje_anticipo = 100)
);
CREATE INDEX pedido_usuario_idx ON pedido (usuario_id);
CREATE INDEX pedido_estado_idx  ON pedido (estado);

CREATE TABLE pedido_item (
    id                 bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pedido_id          bigint NOT NULL REFERENCES pedido,
    producto_id        bigint NOT NULL REFERENCES producto,
    variante_id        bigint REFERENCES variante,   -- no nulo = salió de existencia
    nombre_producto    text NOT NULL,                -- copias: el pedido no cambia si cambia el catálogo
    precio_base        numeric(10,2) NOT NULL CHECK (precio_base >= 0),
    precio_unitario    numeric(10,2) NOT NULL CHECK (precio_unitario >= 0),
    cantidad           smallint NOT NULL CHECK (cantidad > 0),
    estado_produccion  estado_produccion NOT NULL DEFAULT 'en_cola',
    produccion_inicio  timestamptz,
    produccion_fin     timestamptz
);
CREATE INDEX pedido_item_pedido_idx ON pedido_item (pedido_id);

CREATE TABLE pedido_item_opcion (
    pedido_item_id  bigint NOT NULL REFERENCES pedido_item,
    grupo_id        smallint NOT NULL,
    opcion_id       bigint NOT NULL,
    nombre_grupo    text NOT NULL,
    nombre_opcion   text NOT NULL,
    precio_extra    numeric(10,2) NOT NULL CHECK (precio_extra >= 0),
    PRIMARY KEY (pedido_item_id, grupo_id),
    FOREIGN KEY (opcion_id, grupo_id) REFERENCES opcion (id, grupo_id)
);

-- Agregar un método de pago = insertar una fila aquí (no se toca el esquema)
CREATE TABLE metodo_pago (
    id      smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    clave   text NOT NULL UNIQUE,
    nombre  text NOT NULL,
    activo  boolean NOT NULL DEFAULT true
);
INSERT INTO metodo_pago (clave, nombre) VALUES ('transferencia', 'Transferencia bancaria');

CREATE TABLE pago (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pedido_id        bigint NOT NULL REFERENCES pedido,
    tipo             tipo_pago NOT NULL,
    monto            numeric(10,2) NOT NULL CHECK (monto > 0),
    metodo_pago_id   smallint NOT NULL REFERENCES metodo_pago,
    estado           estado_pago NOT NULL DEFAULT 'pendiente',
    referencia       text,          -- clave de rastreo de la transferencia
    comprobante_url  text,          -- captura que sube el cliente
    confirmado_por   bigint REFERENCES usuario,   -- admin que validó el depósito
    creado_en        timestamptz NOT NULL DEFAULT now(),
    confirmado_en    timestamptz,
    CHECK ((estado = 'confirmado') = (confirmado_en IS NOT NULL))
);
CREATE INDEX pago_pedido_idx ON pago (pedido_id);

CREATE TABLE pedido_historial (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pedido_id   bigint NOT NULL REFERENCES pedido,
    estado      estado_pedido NOT NULL,
    nota        text,
    usuario_id  bigint REFERENCES usuario,
    creado_en   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX pedido_historial_pedido_idx ON pedido_historial (pedido_id);

-- ---------- Cancelaciones ----------
-- Cuánto se retiene según qué tan avanzado va el mueble.
-- LOS PORCENTAJES SON DE EJEMPLO: los define el cliente.
CREATE TABLE politica_cancelacion (
    etapa                 estado_produccion PRIMARY KEY,
    porcentaje_retencion  numeric(5,2) NOT NULL CHECK (porcentaje_retencion BETWEEN 0 AND 100),
    descripcion           text NOT NULL
);
INSERT INTO politica_cancelacion (etapa, porcentaje_retencion, descripcion) VALUES
    ('en_cola',          0, 'Aún no inicia la fabricación: devolución completa'),
    ('en_fabricacion',  30, 'Ya en fabricación: se cobra un cargo por cancelar'),
    ('terminado',      100, 'Mueble terminado: sin devolución');

-- Una fila por pedido cancelado, con los montos congelados al momento de cancelar.
-- La devolución en sí se registra en "pago" con tipo 'reembolso'.
CREATE TABLE cancelacion (
    pedido_id             bigint PRIMARY KEY REFERENCES pedido,
    etapa                 estado_produccion NOT NULL,
    porcentaje_retencion  numeric(5,2) NOT NULL CHECK (porcentaje_retencion BETWEEN 0 AND 100),
    monto_pagado          numeric(10,2) NOT NULL CHECK (monto_pagado >= 0),
    monto_retenido        numeric(10,2) NOT NULL CHECK (monto_retenido >= 0 AND monto_retenido <= monto_pagado),
    monto_reembolso       numeric(10,2) GENERATED ALWAYS AS (monto_pagado - monto_retenido) STORED,
    motivo                text,
    solicitada_por        bigint NOT NULL REFERENCES usuario,
    creado_en             timestamptz NOT NULL DEFAULT now()
);

-- ---------- Vistas del panel de administración ----------
CREATE VIEW v_control_anticipos AS
SELECT p.id AS pedido_id, p.folio, p.estado, p.total,
       round(p.total * p.porcentaje_anticipo / 100, 2) AS anticipo_requerido,
       coalesce(sum(CASE WHEN g.tipo = 'reembolso' THEN -g.monto ELSE g.monto END), 0) AS pagado,
       p.total - coalesce(sum(CASE WHEN g.tipo = 'reembolso' THEN -g.monto ELSE g.monto END), 0) AS saldo
FROM pedido p
LEFT JOIN pago g ON g.pedido_id = p.id AND g.estado = 'confirmado'
GROUP BY p.id;

CREATE VIEW v_cola_produccion AS
SELECT i.id AS pedido_item_id, p.folio, i.nombre_producto, i.cantidad,
       i.estado_produccion, p.fecha_entrega_estimada, p.creado_en
FROM pedido_item i
JOIN pedido p ON p.id = i.pedido_id
WHERE p.estado = 'en_produccion'
  AND i.variante_id IS NULL
  AND i.estado_produccion <> 'terminado'
ORDER BY p.fecha_entrega_estimada NULLS LAST, p.creado_en;

-- Lo que se le muestra al cliente ANTES de confirmar que cancela.
-- La etapa del pedido es la del mueble más avanzado; los de existencia no cuentan.
-- La retención es un porcentaje del total, sin pasar de lo que ya pagó.
CREATE VIEW v_cancelacion_estimada AS
SELECT a.pedido_id, a.folio,
       coalesce(e.etapa, 'en_cola') AS etapa,
       pc.porcentaje_retencion,
       a.pagado,
       least(a.pagado, round(a.total * pc.porcentaje_retencion / 100, 2)) AS monto_retenido,
       a.pagado - least(a.pagado, round(a.total * pc.porcentaje_retencion / 100, 2)) AS monto_reembolso
FROM v_control_anticipos a
LEFT JOIN (
    SELECT pedido_id, max(estado_produccion) AS etapa
    FROM pedido_item
    WHERE variante_id IS NULL
    GROUP BY pedido_id
) e ON e.pedido_id = a.pedido_id
JOIN politica_cancelacion pc ON pc.etapa = coalesce(e.etapa, 'en_cola')
WHERE a.estado NOT IN ('entregado', 'cancelado');

-- ===================== db/02_funciones.sql =====================
-- Pool Mueblería (Dara) · lógica de negocio
-- Cada función es una operación completa: o se hace toda o no se hace nada.
-- El backend solo las llama; no necesita repetir estas reglas.

-- ¿El usuario es administrador activo?
CREATE FUNCTION es_admin(p_usuario_id bigint) RETURNS boolean
LANGUAGE sql STABLE AS $$
    SELECT EXISTS (SELECT 1 FROM usuario WHERE id = p_usuario_id AND rol = 'admin' AND activo);
$$;

-- Suma días hábiles (lunes a viernes). No considera días festivos.
CREATE FUNCTION sumar_dias_habiles(p_desde date, p_dias integer) RETURNS date
LANGUAGE sql STABLE AS $$
    SELECT d::date
    FROM generate_series(p_desde::timestamp + interval '1 day',
                         p_desde::timestamp + make_interval(days => p_dias * 2 + 7),
                         interval '1 day') AS d
    WHERE extract(isodow FROM d) < 6
    ORDER BY d
    OFFSET p_dias - 1 LIMIT 1;
$$;

-- Total pagado de un pedido: pagos confirmados menos reembolsos confirmados.
CREATE FUNCTION pagado_neto(p_pedido_id bigint) RETURNS numeric
LANGUAGE sql STABLE AS $$
    SELECT coalesce(sum(CASE WHEN tipo = 'reembolso' THEN -monto ELSE monto END), 0)
    FROM pago
    WHERE pedido_id = p_pedido_id AND estado = 'confirmado';
$$;

-- ---------------------------------------------------------------------------
-- Convierte el carrito del usuario en un pedido.
--   · Valida que cada mueble tenga una opción elegida en todos sus grupos.
--   · Copia nombres y precios al pedido (ya no dependen del catálogo).
--   · Si existe una unidad terminada con esa misma configuración, la aparta
--     de la existencia; si no, el mueble entra a la cola de producción.
--   · Vacía el carrito (no toca "Tus selecciones").
-- Devuelve el id del pedido.
-- ---------------------------------------------------------------------------
CREATE FUNCTION crear_pedido(
    p_usuario_id    bigint,
    p_plan          plan_pago,
    p_direccion_id  bigint,
    p_costo_envio   numeric DEFAULT 0
) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
    v_usuario      usuario%ROWTYPE;
    v_dir          direccion%ROWTYPE;
    v_pedido_id    bigint;
    v_item         record;
    v_item_id      bigint;
    v_variante_id  bigint;
    v_precio       numeric(10,2);
    v_subtotal     numeric(10,2) := 0;
    v_items        integer := 0;
    v_grupos       integer;
    v_elegidas     integer;
BEGIN
    SELECT * INTO v_usuario FROM usuario WHERE id = p_usuario_id AND activo;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El usuario % no existe o está inactivo', p_usuario_id;
    END IF;

    SELECT * INTO v_dir FROM direccion WHERE id = p_direccion_id AND usuario_id = p_usuario_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'La dirección % no pertenece al usuario', p_direccion_id;
    END IF;

    INSERT INTO pedido (usuario_id, plan, porcentaje_anticipo, subtotal, costo_envio,
                        entrega_destinatario, entrega_telefono, entrega_direccion, entrega_codigo_postal)
    VALUES (p_usuario_id, p_plan,
            CASE WHEN p_plan = 'pago_completo' THEN 100 ELSE 80 END,
            0, p_costo_envio,
            v_usuario.nombre, v_usuario.telefono,
            concat_ws(', ',
                      v_dir.calle || ' ' || v_dir.numero_ext || coalesce(' int. ' || v_dir.numero_int, ''),
                      v_dir.colonia, v_dir.municipio, v_dir.estado),
            v_dir.codigo_postal)
    RETURNING id INTO v_pedido_id;

    FOR v_item IN
        SELECT ci.id, ci.producto_id, ci.cantidad, pr.nombre, pr.precio_base, pr.activo
        FROM carrito_item ci
        JOIN producto pr ON pr.id = ci.producto_id
        WHERE ci.usuario_id = p_usuario_id AND NOT ci.guardado
        ORDER BY ci.id
        FOR UPDATE OF ci
    LOOP
        v_items := v_items + 1;

        IF NOT v_item.activo THEN
            RAISE EXCEPTION 'El producto "%" ya no está disponible', v_item.nombre;
        END IF;

        -- Una opción vigente por cada grupo que ofrece el producto
        SELECT count(DISTINCT grupo_id) INTO v_grupos
        FROM producto_opcion
        WHERE producto_id = v_item.producto_id AND activo;

        SELECT count(*) INTO v_elegidas
        FROM carrito_item_opcion co
        JOIN producto_opcion po ON po.producto_id = co.producto_id AND po.opcion_id = co.opcion_id
        WHERE co.carrito_item_id = v_item.id AND po.activo;

        IF v_elegidas <> v_grupos
           OR v_elegidas <> (SELECT count(*) FROM carrito_item_opcion WHERE carrito_item_id = v_item.id) THEN
            RAISE EXCEPTION 'La configuración de "%" está incompleta o tiene opciones que ya no se ofrecen', v_item.nombre;
        END IF;

        SELECT v_item.precio_base + coalesce(sum(po.precio_extra), 0) INTO v_precio
        FROM carrito_item_opcion co
        JOIN producto_opcion po ON po.producto_id = co.producto_id AND po.opcion_id = co.opcion_id
        WHERE co.carrito_item_id = v_item.id;

        -- ¿Hay unidades terminadas con exactamente esta configuración?
        SELECT v.id INTO v_variante_id
        FROM variante v
        WHERE v.producto_id = v_item.producto_id
          AND v.existencia >= v_item.cantidad
          AND (SELECT count(*) FROM variante_opcion vo WHERE vo.variante_id = v.id) = v_elegidas
          AND NOT EXISTS (
                SELECT 1 FROM carrito_item_opcion co
                WHERE co.carrito_item_id = v_item.id
                  AND NOT EXISTS (SELECT 1 FROM variante_opcion vo
                                  WHERE vo.variante_id = v.id AND vo.opcion_id = co.opcion_id))
        ORDER BY v.id
        LIMIT 1
        FOR UPDATE OF v;

        IF FOUND THEN
            UPDATE variante SET existencia = existencia - v_item.cantidad WHERE id = v_variante_id;
        ELSE
            v_variante_id := NULL;
        END IF;

        INSERT INTO pedido_item (pedido_id, producto_id, variante_id, nombre_producto,
                                 precio_base, precio_unitario, cantidad, estado_produccion)
        VALUES (v_pedido_id, v_item.producto_id, v_variante_id, v_item.nombre,
                v_item.precio_base, v_precio, v_item.cantidad,
                CASE WHEN v_variante_id IS NULL THEN 'en_cola' ELSE 'terminado' END::estado_produccion)
        RETURNING id INTO v_item_id;

        INSERT INTO pedido_item_opcion (pedido_item_id, grupo_id, opcion_id, nombre_grupo, nombre_opcion, precio_extra)
        SELECT v_item_id, co.grupo_id, co.opcion_id, g.nombre, o.nombre, po.precio_extra
        FROM carrito_item_opcion co
        JOIN producto_opcion po ON po.producto_id = co.producto_id AND po.opcion_id = co.opcion_id
        JOIN opcion o ON o.id = co.opcion_id
        JOIN grupo_opcion g ON g.id = co.grupo_id
        WHERE co.carrito_item_id = v_item.id;

        v_subtotal := v_subtotal + v_precio * v_item.cantidad;
    END LOOP;

    IF v_items = 0 THEN
        RAISE EXCEPTION 'El carrito está vacío';
    END IF;

    UPDATE pedido SET subtotal = v_subtotal WHERE id = v_pedido_id;

    INSERT INTO pedido_historial (pedido_id, estado, nota, usuario_id)
    VALUES (v_pedido_id, 'pendiente_anticipo', 'Pedido creado', p_usuario_id);

    DELETE FROM carrito_item WHERE usuario_id = p_usuario_id AND NOT guardado;

    RETURN v_pedido_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- El cliente avisa que hizo un pago (por ejemplo, sube su comprobante de
-- transferencia). Queda "pendiente" hasta que un administrador lo confirme.
-- Devuelve el id del pago.
-- ---------------------------------------------------------------------------
CREATE FUNCTION registrar_pago(
    p_pedido_id        bigint,
    p_tipo             tipo_pago,
    p_monto            numeric,
    p_metodo_clave     text DEFAULT 'transferencia',
    p_referencia       text DEFAULT NULL,
    p_comprobante_url  text DEFAULT NULL
) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
    v_pedido     pedido%ROWTYPE;
    v_metodo_id  smallint;
    v_saldo      numeric(10,2);
    v_pago_id    bigint;
BEGIN
    IF p_tipo = 'reembolso' THEN
        RAISE EXCEPTION 'Los reembolsos se generan al cancelar el pedido, no aquí';
    END IF;

    SELECT * INTO v_pedido FROM pedido WHERE id = p_pedido_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pedido % no existe', p_pedido_id;
    END IF;
    IF v_pedido.estado IN ('cancelado', 'entregado') THEN
        RAISE EXCEPTION 'El pedido % está %, ya no admite pagos', v_pedido.folio, v_pedido.estado;
    END IF;

    SELECT id INTO v_metodo_id FROM metodo_pago WHERE clave = p_metodo_clave AND activo;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El método de pago "%" no existe o está desactivado', p_metodo_clave;
    END IF;

    v_saldo := v_pedido.total - pagado_neto(p_pedido_id);
    IF p_monto IS NULL OR p_monto <= 0 OR p_monto > v_saldo THEN
        RAISE EXCEPTION 'Monto inválido: % (saldo pendiente del pedido: %)', p_monto, v_saldo;
    END IF;

    INSERT INTO pago (pedido_id, tipo, monto, metodo_pago_id, referencia, comprobante_url)
    VALUES (p_pedido_id, p_tipo, p_monto, v_metodo_id, p_referencia, p_comprobante_url)
    RETURNING id INTO v_pago_id;

    RETURN v_pago_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- Un administrador confirma que el dinero sí llegó (o que el reembolso ya se
-- envió). Si con este pago se cubre el anticipo, el pedido arranca:
-- pasa a producción y se calcula la fecha estimada de entrega.
-- Devuelve el estado en que quedó el pedido.
-- ---------------------------------------------------------------------------
CREATE FUNCTION confirmar_pago(p_pago_id bigint, p_admin_id bigint) RETURNS estado_pedido
LANGUAGE plpgsql AS $$
DECLARE
    v_pedido_id  bigint;
    v_pedido     pedido%ROWTYPE;
    v_pago       pago%ROWTYPE;
    v_dias       integer;
    v_nuevo      estado_pedido;
BEGIN
    IF NOT es_admin(p_admin_id) THEN
        RAISE EXCEPTION 'Solo un administrador puede confirmar pagos';
    END IF;

    SELECT pedido_id INTO v_pedido_id FROM pago WHERE id = p_pago_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pago % no existe', p_pago_id;
    END IF;

    -- Siempre se bloquea primero el pedido y después el pago (evita interbloqueos)
    SELECT * INTO v_pedido FROM pedido WHERE id = v_pedido_id FOR UPDATE;
    SELECT * INTO v_pago   FROM pago   WHERE id = p_pago_id   FOR UPDATE;

    IF v_pago.estado <> 'pendiente' THEN
        RAISE EXCEPTION 'El pago % ya fue %', p_pago_id, v_pago.estado;
    END IF;

    UPDATE pago
    SET estado = 'confirmado', confirmado_en = now(), confirmado_por = p_admin_id
    WHERE id = p_pago_id;

    v_nuevo := v_pedido.estado;

    IF v_pedido.estado = 'pendiente_anticipo'
       AND pagado_neto(v_pedido_id) >= round(v_pedido.total * v_pedido.porcentaje_anticipo / 100, 2) THEN

        SELECT max(pr.dias_produccion_max) INTO v_dias
        FROM pedido_item i
        JOIN producto pr ON pr.id = i.producto_id
        WHERE i.pedido_id = v_pedido_id AND i.estado_produccion <> 'terminado';

        IF v_dias IS NULL THEN
            v_nuevo := 'listo_para_entrega';      -- todo salió de existencia
            UPDATE pedido SET estado = v_nuevo WHERE id = v_pedido_id;
        ELSE
            v_nuevo := 'en_produccion';
            UPDATE pedido
            SET estado = v_nuevo,
                fecha_entrega_estimada = sumar_dias_habiles(current_date, v_dias)
            WHERE id = v_pedido_id;
        END IF;

        INSERT INTO pedido_historial (pedido_id, estado, nota, usuario_id)
        VALUES (v_pedido_id, v_nuevo, 'Anticipo confirmado', p_admin_id);
    END IF;

    RETURN v_nuevo;
END;
$$;

-- Un administrador rechaza un pago que no pudo comprobar.
CREATE FUNCTION rechazar_pago(p_pago_id bigint, p_admin_id bigint) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
    IF NOT es_admin(p_admin_id) THEN
        RAISE EXCEPTION 'Solo un administrador puede rechazar pagos';
    END IF;

    UPDATE pago SET estado = 'rechazado' WHERE id = p_pago_id AND estado = 'pendiente';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pago % no existe o ya no está pendiente', p_pago_id;
    END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Avanza un mueble un paso en el taller: en_cola -> en_fabricacion -> terminado.
-- Cuando todos los muebles del pedido están terminados, el pedido pasa a
-- "listo_para_entrega". Devuelve el estado en que quedó el mueble.
-- ---------------------------------------------------------------------------
CREATE FUNCTION avanzar_produccion(p_pedido_item_id bigint, p_admin_id bigint) RETURNS estado_produccion
LANGUAGE plpgsql AS $$
DECLARE
    v_pedido_id  bigint;
    v_pedido     pedido%ROWTYPE;
    v_item       pedido_item%ROWTYPE;
    v_nuevo      estado_produccion;
BEGIN
    IF NOT es_admin(p_admin_id) THEN
        RAISE EXCEPTION 'Solo un administrador puede mover la cola de producción';
    END IF;

    SELECT pedido_id INTO v_pedido_id FROM pedido_item WHERE id = p_pedido_item_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El artículo % no existe', p_pedido_item_id;
    END IF;

    SELECT * INTO v_pedido FROM pedido      WHERE id = v_pedido_id      FOR UPDATE;
    SELECT * INTO v_item   FROM pedido_item WHERE id = p_pedido_item_id FOR UPDATE;

    IF v_pedido.estado <> 'en_produccion' THEN
        RAISE EXCEPTION 'El pedido % está "%": no se puede fabricar', v_pedido.folio, v_pedido.estado;
    END IF;

    IF v_item.estado_produccion = 'en_cola' THEN
        v_nuevo := 'en_fabricacion';
        UPDATE pedido_item SET estado_produccion = v_nuevo, produccion_inicio = now() WHERE id = p_pedido_item_id;
    ELSIF v_item.estado_produccion = 'en_fabricacion' THEN
        v_nuevo := 'terminado';
        UPDATE pedido_item SET estado_produccion = v_nuevo, produccion_fin = now() WHERE id = p_pedido_item_id;
    ELSE
        RAISE EXCEPTION 'El artículo % ya está terminado', p_pedido_item_id;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pedido_item WHERE pedido_id = v_pedido_id AND estado_produccion <> 'terminado') THEN
        UPDATE pedido SET estado = 'listo_para_entrega' WHERE id = v_pedido_id;
        INSERT INTO pedido_historial (pedido_id, estado, nota, usuario_id)
        VALUES (v_pedido_id, 'listo_para_entrega', 'Producción terminada', p_admin_id);
    END IF;

    RETURN v_nuevo;
END;
$$;

-- Marca el pedido como entregado. Exige que ya esté liquidado al 100 %.
CREATE FUNCTION entregar_pedido(p_pedido_id bigint, p_admin_id bigint) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
    v_pedido  pedido%ROWTYPE;
    v_saldo   numeric(10,2);
BEGIN
    IF NOT es_admin(p_admin_id) THEN
        RAISE EXCEPTION 'Solo un administrador puede registrar entregas';
    END IF;

    SELECT * INTO v_pedido FROM pedido WHERE id = p_pedido_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pedido % no existe', p_pedido_id;
    END IF;
    IF v_pedido.estado <> 'listo_para_entrega' THEN
        RAISE EXCEPTION 'El pedido % está "%": aún no se puede entregar', v_pedido.folio, v_pedido.estado;
    END IF;

    v_saldo := v_pedido.total - pagado_neto(p_pedido_id);
    IF v_saldo > 0 THEN
        RAISE EXCEPTION 'El pedido % tiene un saldo pendiente de %', v_pedido.folio, v_saldo;
    END IF;

    UPDATE pedido SET estado = 'entregado', entregado_en = now() WHERE id = p_pedido_id;
    INSERT INTO pedido_historial (pedido_id, estado, nota, usuario_id)
    VALUES (p_pedido_id, 'entregado', 'Entregado al cliente', p_admin_id);
END;
$$;

-- ---------------------------------------------------------------------------
-- Cancela un pedido aplicando la política vigente (politica_cancelacion).
--   · Puede cancelarlo su dueño o un administrador.
--   · Congela los montos en "cancelacion".
--   · Si hay algo que devolver, crea un reembolso PENDIENTE: el administrador
--     lo confirma con confirmar_pago() cuando ya hizo la transferencia.
--   · Regresa a la existencia los muebles que habían salido de ahí.
-- Devuelve el monto a reembolsar.
-- ---------------------------------------------------------------------------
CREATE FUNCTION cancelar_pedido(p_pedido_id bigint, p_solicitante_id bigint, p_motivo text DEFAULT NULL)
RETURNS numeric
LANGUAGE plpgsql AS $$
DECLARE
    v_pedido  pedido%ROWTYPE;
    v_est     record;
BEGIN
    SELECT * INTO v_pedido FROM pedido WHERE id = p_pedido_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pedido % no existe', p_pedido_id;
    END IF;
    IF v_pedido.usuario_id <> p_solicitante_id AND NOT es_admin(p_solicitante_id) THEN
        RAISE EXCEPTION 'Solo el cliente del pedido o un administrador pueden cancelarlo';
    END IF;
    IF v_pedido.estado IN ('cancelado', 'entregado') THEN
        RAISE EXCEPTION 'El pedido % ya está %', v_pedido.folio, v_pedido.estado;
    END IF;

    SELECT * INTO v_est FROM v_cancelacion_estimada WHERE pedido_id = p_pedido_id;

    INSERT INTO cancelacion (pedido_id, etapa, porcentaje_retencion, monto_pagado, monto_retenido, motivo, solicitada_por)
    VALUES (p_pedido_id, v_est.etapa, v_est.porcentaje_retencion, v_est.pagado, v_est.monto_retenido, p_motivo, p_solicitante_id);

    IF v_est.monto_reembolso > 0 THEN
        INSERT INTO pago (pedido_id, tipo, monto, metodo_pago_id)
        SELECT p_pedido_id, 'reembolso', v_est.monto_reembolso, id
        FROM metodo_pago WHERE clave = 'transferencia';
    END IF;

    UPDATE variante v
    SET existencia = v.existencia + s.unidades
    FROM (SELECT variante_id, sum(cantidad) AS unidades
          FROM pedido_item
          WHERE pedido_id = p_pedido_id AND variante_id IS NOT NULL
          GROUP BY variante_id) s
    WHERE v.id = s.variante_id;

    UPDATE pedido SET estado = 'cancelado' WHERE id = p_pedido_id;
    INSERT INTO pedido_historial (pedido_id, estado, nota, usuario_id)
    VALUES (p_pedido_id, 'cancelado', coalesce(p_motivo, 'Cancelado'), p_solicitante_id);

    RETURN v_est.monto_reembolso;
END;
$$;

-- ===================== db/03_vistas_app.sql =====================
-- Pool Mueblería (Dara) · consultas listas para las pantallas del sitio

-- Catálogo (producto.html). Ejemplos de filtros:
--   WHERE categoria_slug = 'sofas'
--   WHERE 'Terciopelo' = ANY (materiales)
--   WHERE 'Esmeralda'  = ANY (colores)
--   WHERE entrega_inmediata
--   WHERE precio_base <= 15000
CREATE VIEW v_catalogo AS
SELECT p.id AS producto_id, p.slug, p.nombre, p.descripcion,
       c.nombre AS categoria, c.slug AS categoria_slug,
       p.precio_base,
       (SELECT i.url FROM producto_imagen i WHERE i.producto_id = p.id ORDER BY i.orden LIMIT 1) AS imagen,
       EXISTS (SELECT 1 FROM variante v WHERE v.producto_id = p.id AND v.existencia > 0) AS entrega_inmediata,
       coalesce((SELECT array_agg(DISTINCT m.nombre ORDER BY m.nombre)
                 FROM producto_opcion po
                 JOIN opcion o   ON o.id = po.opcion_id
                 JOIN material m ON m.id = o.material_id
                 WHERE po.producto_id = p.id AND po.activo), '{}') AS materiales,
       coalesce((SELECT array_agg(DISTINCT k.nombre ORDER BY k.nombre)
                 FROM producto_opcion po
                 JOIN opcion o ON o.id = po.opcion_id
                 JOIN color k  ON k.id = o.color_id
                 WHERE po.producto_id = p.id AND po.activo), '{}') AS colores,
       p.dias_produccion_min, p.dias_produccion_max
FROM producto p
JOIN categoria c ON c.id = p.categoria_id
WHERE p.activo;

-- Opciones del configurador (ventana de compra):  WHERE producto_id = ?
CREATE VIEW v_producto_opciones AS
SELECT po.producto_id, g.id AS grupo_id, g.nombre AS grupo,
       o.id AS opcion_id, o.nombre AS opcion, o.descripcion,
       po.precio_extra, po.es_predeterminada,
       m.nombre AS material, k.nombre AS color, k.hex AS color_hex
FROM producto_opcion po
JOIN opcion o       ON o.id = po.opcion_id
JOIN grupo_opcion g ON g.id = po.grupo_id
LEFT JOIN material m ON m.id = o.material_id
LEFT JOIN color k    ON k.id = o.color_id
WHERE po.activo
ORDER BY po.producto_id, g.id, po.es_predeterminada DESC, po.precio_extra, o.nombre;

-- Carrito y "Tus selecciones" con el precio ya calculado:  WHERE usuario_id = ? AND NOT guardado
CREATE VIEW v_carrito AS
SELECT ci.id AS carrito_item_id, ci.usuario_id, ci.guardado,
       pr.id AS producto_id, pr.nombre, ci.cantidad,
       pr.precio_base + coalesce(sum(po.precio_extra), 0) AS precio_unitario,
       (pr.precio_base + coalesce(sum(po.precio_extra), 0)) * ci.cantidad AS importe,
       string_agg(g.nombre || ': ' || o.nombre, ' · ' ORDER BY g.id) AS configuracion
FROM carrito_item ci
JOIN producto pr ON pr.id = ci.producto_id
LEFT JOIN carrito_item_opcion co ON co.carrito_item_id = ci.id
LEFT JOIN producto_opcion po     ON po.producto_id = co.producto_id AND po.opcion_id = co.opcion_id
LEFT JOIN opcion o               ON o.id = co.opcion_id
LEFT JOIN grupo_opcion g         ON g.id = co.grupo_id
GROUP BY ci.id, pr.id;

-- "Pedidos" del cliente:  WHERE usuario_id = ?
CREATE VIEW v_mis_pedidos AS
SELECT p.id AS pedido_id, p.usuario_id, p.folio, p.estado, p.plan,
       p.total, a.anticipo_requerido, a.pagado, a.saldo,
       p.fecha_entrega_estimada, p.creado_en
FROM pedido p
JOIN v_control_anticipos a ON a.pedido_id = p.id;

-- Detalle de un pedido:  WHERE pedido_id = ?
CREATE VIEW v_pedido_detalle AS
SELECT i.pedido_id, i.id AS pedido_item_id, i.nombre_producto, i.cantidad,
       i.precio_unitario, i.precio_unitario * i.cantidad AS importe,
       i.estado_produccion, i.variante_id IS NOT NULL AS de_existencia,
       (SELECT string_agg(io.nombre_grupo || ': ' || io.nombre_opcion, ' · ' ORDER BY io.grupo_id)
        FROM pedido_item_opcion io WHERE io.pedido_item_id = i.id) AS configuracion
FROM pedido_item i;

-- ===================== supabase/04_roles.sql =====================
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

-- ===================== db/05_catalogo.sql =====================
-- Pool Mueblería (Dara) · catálogo inicial
-- Productos, precios, opciones e imágenes tomados del prototipo (index.html,
-- producto.html y Guardado.txt). VALIDAR CON EL CLIENTE antes de publicar:
--   · Solo el Sofá Modular Oslo y el Sofá Premium tienen opciones con sobreprecio
--     en el prototipo; los demás quedan con su configuración base.
--   · Las imágenes son las de muestra (Unsplash), no fotos reales del taller.

INSERT INTO categoria (nombre, slug) VALUES
    ('Sofás',            'sofas'),
    ('Sillones',         'sillones'),
    ('Salas modulares',  'salas-modulares'),
    ('Mesas de centro',  'mesas-de-centro');

INSERT INTO material (nombre) VALUES
    ('Lino'), ('Terciopelo'), ('Piel sintética'), ('Cuero natural'),
    ('Tela antiderrames'), ('Madera de roble');

INSERT INTO color (nombre, hex) VALUES
    ('Blanco',    '#F5F5F7'),
    ('Gris',      '#9CA3AF'),
    ('Esmeralda', '#065F46'),
    ('Café',      '#3E2723'),
    ('Negro',     '#1C1C1E');

INSERT INTO grupo_opcion (nombre) VALUES ('Tamaño'), ('Acabado');

-- Opciones de tamaño
INSERT INTO opcion (grupo_id, nombre, descripcion)
SELECT g.id, x.nombre, x.descripcion
FROM (VALUES
    ('1 Plaza',                 NULL),
    ('2 Plazas',                NULL),
    ('3 Plazas (Estándar)',     '2.10m de largo. Ideal para salas medianas.'),
    ('Modular en L (4 Plazas)', '2.80m x 1.60m. Máximo confort familiar.')
) AS x(nombre, descripcion)
JOIN grupo_opcion g ON g.nombre = 'Tamaño';

-- Opciones de acabado, con el material y color que alimentan los filtros
INSERT INTO opcion (grupo_id, nombre, descripcion, material_id, color_id)
SELECT g.id, x.nombre, x.descripcion, m.id, k.id
FROM (VALUES
    ('Lino Blanco',             'Fresco, transpirable y elegante.',        'Lino',              'Blanco'),
    ('Terciopelo Esmeralda',    'Toque suave y aspecto lujoso.',           'Terciopelo',        'Esmeralda'),
    ('Terciopelo Café',         NULL,                                      'Terciopelo',        'Café'),
    ('Piel Sintética Premium',  'Fácil limpieza y máxima durabilidad.',    'Piel sintética',    NULL),
    ('Tela Antiderrames Gris',  NULL,                                      'Tela antiderrames', 'Gris'),
    ('Cuero Natural',           NULL,                                      'Cuero natural',     NULL),
    ('Roble Natural',           NULL,                                      'Madera de roble',   NULL)
) AS x(nombre, descripcion, material, color)
JOIN grupo_opcion g ON g.nombre = 'Acabado'
JOIN material m     ON m.nombre = x.material
LEFT JOIN color k   ON k.nombre = x.color;

INSERT INTO producto (categoria_id, nombre, slug, descripcion, precio_base)
SELECT c.id, x.nombre, x.slug, x.descripcion, x.precio
FROM (VALUES
    ('sofas',           'Sofá Modular Oslo',   'sofa-modular-oslo',   'Lino blanco • 3 Plazas',          12500),
    ('sofas',           'Sofá Premium Cuero',  'sofa-premium-cuero',  'Cuero Natural • 3 Plazas',        22000),
    ('sofas',           'Sofá Cama Piel',      'sofa-cama-piel',      'Piel Sintética • 2 Plazas',        8700),
    ('salas-modulares', 'Sofá Seccional Gris', 'sofa-seccional-gris', 'Tela Antiderrames • 4 Plazas',    15800),
    ('sillones',        'Sillón Nórdico',      'sillon-nordico',      'Terciopelo Café • 1 Plaza',        4200),
    ('sillones',        'Sillón Velvet',       'sillon-velvet',       'Terciopelo Esmeralda • 1 Plaza',   5200),
    ('mesas-de-centro', 'Mesita Café Pool',    'mesita-cafe-pool',    'Madera de Roble',                  2500)
) AS x(categoria, nombre, slug, descripcion, precio)
JOIN categoria c ON c.slug = x.categoria;

INSERT INTO producto_imagen (producto_id, url)
SELECT p.id, x.url
FROM (VALUES
    ('sofa-modular-oslo',   'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&q=80&w=600'),
    ('sofa-premium-cuero',  'https://images.unsplash.com/photo-1550254478-ead40cc54513?auto=format&fit=crop&q=80&w=600'),
    ('sofa-cama-piel',      'https://images.unsplash.com/photo-1540574163026-643ea20ade25?auto=format&fit=crop&q=80&w=600'),
    ('sofa-seccional-gris', 'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&q=80&w=600'),
    ('sillon-nordico',      'https://images.unsplash.com/photo-1493663284031-b7e3aefcae8e?auto=format&fit=crop&q=80&w=600'),
    ('sillon-velvet',       'https://images.unsplash.com/photo-1567016432779-094069958ea5?auto=format&fit=crop&q=80&w=600'),
    ('mesita-cafe-pool',    'https://images.unsplash.com/photo-1533090368676-1fd25485d282?auto=format&fit=crop&q=80&w=600')
) AS x(slug, url)
JOIN producto p ON p.slug = x.slug;

-- Qué opciones ofrece cada producto, cuánto suma cada una y cuál va incluida
INSERT INTO producto_opcion (producto_id, opcion_id, grupo_id, precio_extra, es_predeterminada)
SELECT p.id, o.id, o.grupo_id, x.extra, x.incluida
FROM (VALUES
    ('sofa-modular-oslo',   '3 Plazas (Estándar)',        0, true),
    ('sofa-modular-oslo',   'Modular en L (4 Plazas)', 4000, false),
    ('sofa-modular-oslo',   'Lino Blanco',                0, true),
    ('sofa-modular-oslo',   'Terciopelo Esmeralda',     800, false),
    ('sofa-modular-oslo',   'Piel Sintética Premium',  1200, false),
    ('sofa-premium-cuero',  '3 Plazas (Estándar)',        0, true),
    ('sofa-premium-cuero',  'Modular en L (4 Plazas)', 4500, false),
    ('sofa-premium-cuero',  'Cuero Natural',              0, true),
    ('sofa-cama-piel',      '2 Plazas',                   0, true),
    ('sofa-cama-piel',      'Piel Sintética Premium',     0, true),
    ('sofa-seccional-gris', 'Modular en L (4 Plazas)',    0, true),
    ('sofa-seccional-gris', 'Tela Antiderrames Gris',     0, true),
    ('sillon-nordico',      '1 Plaza',                    0, true),
    ('sillon-nordico',      'Terciopelo Café',            0, true),
    ('sillon-velvet',       '1 Plaza',                    0, true),
    ('sillon-velvet',       'Terciopelo Esmeralda',       0, true),
    ('mesita-cafe-pool',    'Roble Natural',              0, true)
) AS x(slug, opcion, extra, incluida)
JOIN producto p ON p.slug = x.slug
JOIN opcion o   ON o.nombre = x.opcion;

-- Si un nombre quedó mal escrito arriba, el JOIN lo descarta en silencio.
-- Esta comprobación detiene la carga en ese caso.
DO $$
BEGIN
    IF (SELECT count(*) FROM opcion) <> 11
       OR (SELECT count(*) FROM producto) <> 7
       OR (SELECT count(*) FROM producto_imagen) <> 7
       OR (SELECT count(*) FROM producto_opcion) <> 17 THEN
        RAISE EXCEPTION 'El catálogo no se cargó completo: revisa los nombres en 05_catalogo.sql';
    END IF;
END $$;

-- ===================== db/06_datos_prueba.sql =====================
-- Pool Mueblería (Dara) · datos SOLO PARA DESARROLLO
-- Borra este archivo (o no lo cargues) en la instalación real del cliente.
--
--   Administrador:  admin@poolmuebleria.test    contraseña: admin1234
--   Cliente:        cliente@poolmuebleria.test  contraseña: cliente1234
--
-- Las contraseñas se guardan con bcrypt, compatible con password_verify() de PHP.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

INSERT INTO usuario (nombre, correo, password_hash, rol)
VALUES ('Administrador', 'admin@poolmuebleria.test', crypt('admin1234', gen_salt('bf', 10)), 'admin');

INSERT INTO usuario (nombre, correo, password_hash, telefono, fecha_nacimiento, acepto_terminos_en)
VALUES ('Cliente de Prueba', 'cliente@poolmuebleria.test', crypt('cliente1234', gen_salt('bf', 10)),
        '4421234567', '1995-05-20', now());

INSERT INTO direccion (usuario_id, calle, numero_ext, colonia, codigo_postal, municipio)
SELECT id, 'Av. Tecnológico', '100', 'Centro', '76000', 'Santiago de Querétaro'
FROM usuario WHERE correo = 'cliente@poolmuebleria.test';

-- Existencias de ejemplo para probar "Entrega inmediata"
INSERT INTO variante (producto_id, sku, existencia)
SELECT id, 'SIL-NOR-1P-TCAFE', 2 FROM producto WHERE slug = 'sillon-nordico';

INSERT INTO variante (producto_id, sku, existencia)
SELECT id, 'MES-CAFE-ROBLE', 3 FROM producto WHERE slug = 'mesita-cafe-pool';

-- Cada variante lleva la configuración base (opciones incluidas) de su producto
INSERT INTO variante_opcion (variante_id, producto_id, opcion_id, grupo_id)
SELECT v.id, v.producto_id, po.opcion_id, po.grupo_id
FROM variante v
JOIN producto_opcion po ON po.producto_id = v.producto_id AND po.es_predeterminada;

-- ===================== db/07_correcciones_001.sql =====================
-- Migración 001 · 2026-11-19 · Corrige pagos, cancelaciones y permisos
--   A. No se puede cobrar más que el total del pedido.
--   B. No se cancela un pedido con un comprobante en revisión, ni se confirman
--      pagos de pedidos cancelados o entregados.
--   C. La aplicación (pool_app) ya no puede escribir directo en pedidos, pagos
--      ni roles: solo a través de las funciones.

-- ---------- A. registrar_pago: el saldo también descuenta lo que está en revisión ----------
CREATE OR REPLACE FUNCTION registrar_pago(
    p_pedido_id        bigint,
    p_tipo             tipo_pago,
    p_monto            numeric,
    p_metodo_clave     text DEFAULT 'transferencia',
    p_referencia       text DEFAULT NULL,
    p_comprobante_url  text DEFAULT NULL
) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_pedido     pedido%ROWTYPE;
    v_metodo_id  smallint;
    v_saldo      numeric(10,2);
    v_pago_id    bigint;
BEGIN
    IF p_tipo = 'reembolso' THEN
        RAISE EXCEPTION 'Los reembolsos se generan al cancelar el pedido, no aquí';
    END IF;

    SELECT * INTO v_pedido FROM pedido WHERE id = p_pedido_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pedido % no existe', p_pedido_id;
    END IF;
    IF v_pedido.estado IN ('cancelado', 'entregado') THEN
        RAISE EXCEPTION 'El pedido % está %, ya no admite pagos', v_pedido.folio, v_pedido.estado;
    END IF;

    SELECT id INTO v_metodo_id FROM metodo_pago WHERE clave = p_metodo_clave AND activo;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El método de pago "%" no existe o está desactivado', p_metodo_clave;
    END IF;

    -- Saldo = total − confirmado − comprobantes que siguen en revisión
    v_saldo := v_pedido.total - pagado_neto(p_pedido_id)
             - coalesce((SELECT sum(monto) FROM pago
                         WHERE pedido_id = p_pedido_id AND estado = 'pendiente' AND tipo <> 'reembolso'), 0);
    IF p_monto IS NULL OR p_monto <= 0 OR p_monto > v_saldo THEN
        RAISE EXCEPTION 'Monto inválido: % (saldo pendiente del pedido, sin contar pagos en revisión: %)', p_monto, v_saldo;
    END IF;

    INSERT INTO pago (pedido_id, tipo, monto, metodo_pago_id, referencia, comprobante_url)
    VALUES (p_pedido_id, p_tipo, p_monto, v_metodo_id, p_referencia, p_comprobante_url)
    RETURNING id INTO v_pago_id;

    RETURN v_pago_id;
END;
$$;

-- ---------- A y B. confirmar_pago: revisa saldo y estado antes de confirmar ----------
CREATE OR REPLACE FUNCTION confirmar_pago(p_pago_id bigint, p_admin_id bigint) RETURNS estado_pedido
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_pedido_id  bigint;
    v_pedido     pedido%ROWTYPE;
    v_pago       pago%ROWTYPE;
    v_dias       integer;
    v_nuevo      estado_pedido;
BEGIN
    IF NOT es_admin(p_admin_id) THEN
        RAISE EXCEPTION 'Solo un administrador puede confirmar pagos';
    END IF;

    SELECT pedido_id INTO v_pedido_id FROM pago WHERE id = p_pago_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pago % no existe', p_pago_id;
    END IF;

    -- Siempre se bloquea primero el pedido y después el pago (evita interbloqueos)
    SELECT * INTO v_pedido FROM pedido WHERE id = v_pedido_id FOR UPDATE;
    SELECT * INTO v_pago   FROM pago   WHERE id = p_pago_id   FOR UPDATE;

    IF v_pago.estado <> 'pendiente' THEN
        RAISE EXCEPTION 'El pago % ya fue %', p_pago_id, v_pago.estado;
    END IF;

    IF v_pago.tipo <> 'reembolso' THEN
        -- B. Un pedido cancelado o entregado ya no recibe pagos
        IF v_pedido.estado IN ('cancelado', 'entregado') THEN
            RAISE EXCEPTION 'El pedido % está %: rechaza este pago y, si el dinero llegó, devuélvelo', v_pedido.folio, v_pedido.estado;
        END IF;
        -- A. Nunca se confirma más que el total
        IF pagado_neto(v_pedido_id) + v_pago.monto > v_pedido.total THEN
            RAISE EXCEPTION 'Confirmar este pago dejaría el pedido % pagado de más (total %, ya pagado %)',
                            v_pedido.folio, v_pedido.total, pagado_neto(v_pedido_id);
        END IF;
    END IF;

    UPDATE pago
    SET estado = 'confirmado', confirmado_en = now(), confirmado_por = p_admin_id
    WHERE id = p_pago_id;

    v_nuevo := v_pedido.estado;

    IF v_pedido.estado = 'pendiente_anticipo'
       AND pagado_neto(v_pedido_id) >= round(v_pedido.total * v_pedido.porcentaje_anticipo / 100, 2) THEN

        SELECT max(pr.dias_produccion_max) INTO v_dias
        FROM pedido_item i
        JOIN producto pr ON pr.id = i.producto_id
        WHERE i.pedido_id = v_pedido_id AND i.estado_produccion <> 'terminado';

        IF v_dias IS NULL THEN
            v_nuevo := 'listo_para_entrega';      -- todo salió de existencia
            UPDATE pedido SET estado = v_nuevo WHERE id = v_pedido_id;
        ELSE
            v_nuevo := 'en_produccion';
            UPDATE pedido
            SET estado = v_nuevo,
                fecha_entrega_estimada = sumar_dias_habiles(current_date, v_dias)
            WHERE id = v_pedido_id;
        END IF;

        INSERT INTO pedido_historial (pedido_id, estado, nota, usuario_id)
        VALUES (v_pedido_id, v_nuevo, 'Anticipo confirmado', p_admin_id);
    END IF;

    RETURN v_nuevo;
END;
$$;

-- ---------- B. cancelar_pedido: no cancela con comprobantes en revisión ----------
CREATE OR REPLACE FUNCTION cancelar_pedido(p_pedido_id bigint, p_solicitante_id bigint, p_motivo text DEFAULT NULL)
RETURNS numeric
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_pedido  pedido%ROWTYPE;
    v_est     record;
BEGIN
    SELECT * INTO v_pedido FROM pedido WHERE id = p_pedido_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El pedido % no existe', p_pedido_id;
    END IF;
    IF v_pedido.usuario_id <> p_solicitante_id AND NOT es_admin(p_solicitante_id) THEN
        RAISE EXCEPTION 'Solo el cliente del pedido o un administrador pueden cancelarlo';
    END IF;
    IF v_pedido.estado IN ('cancelado', 'entregado') THEN
        RAISE EXCEPTION 'El pedido % ya está %', v_pedido.folio, v_pedido.estado;
    END IF;
    IF EXISTS (SELECT 1 FROM pago WHERE pedido_id = p_pedido_id AND estado = 'pendiente' AND tipo <> 'reembolso') THEN
        RAISE EXCEPTION 'El pedido % tiene un pago en revisión: primero debe confirmarse o rechazarse', v_pedido.folio;
    END IF;

    SELECT * INTO v_est FROM v_cancelacion_estimada WHERE pedido_id = p_pedido_id;

    INSERT INTO cancelacion (pedido_id, etapa, porcentaje_retencion, monto_pagado, monto_retenido, motivo, solicitada_por)
    VALUES (p_pedido_id, v_est.etapa, v_est.porcentaje_retencion, v_est.pagado, v_est.monto_retenido, p_motivo, p_solicitante_id);

    IF v_est.monto_reembolso > 0 THEN
        INSERT INTO pago (pedido_id, tipo, monto, metodo_pago_id)
        SELECT p_pedido_id, 'reembolso', v_est.monto_reembolso, id
        FROM metodo_pago WHERE clave = 'transferencia';
    END IF;

    UPDATE variante v
    SET existencia = v.existencia + s.unidades
    FROM (SELECT variante_id, sum(cantidad) AS unidades
          FROM pedido_item
          WHERE pedido_id = p_pedido_id AND variante_id IS NOT NULL
          GROUP BY variante_id) s
    WHERE v.id = s.variante_id;

    UPDATE pedido SET estado = 'cancelado' WHERE id = p_pedido_id;
    INSERT INTO pedido_historial (pedido_id, estado, nota, usuario_id)
    VALUES (p_pedido_id, 'cancelado', coalesce(p_motivo, 'Cancelado'), p_solicitante_id);

    RETURN v_est.monto_reembolso;
END;
$$;

-- ---------- C. Las demás funciones de pedidos corren con permisos de su dueño ----------
ALTER FUNCTION crear_pedido(bigint, plan_pago, bigint, numeric)  SECURITY DEFINER SET search_path = public, pg_temp;
ALTER FUNCTION rechazar_pago(bigint, bigint)                     SECURITY DEFINER SET search_path = public, pg_temp;
ALTER FUNCTION avanzar_produccion(bigint, bigint)                SECURITY DEFINER SET search_path = public, pg_temp;
ALTER FUNCTION entregar_pedido(bigint, bigint)                   SECURITY DEFINER SET search_path = public, pg_temp;

-- Solo pool_app puede llamarlas (por defecto cualquier usuario podía)
REVOKE EXECUTE ON FUNCTION
    crear_pedido(bigint, plan_pago, bigint, numeric),
    registrar_pago(bigint, tipo_pago, numeric, text, text, text),
    confirmar_pago(bigint, bigint), rechazar_pago(bigint, bigint),
    avanzar_produccion(bigint, bigint), entregar_pedido(bigint, bigint),
    cancelar_pedido(bigint, bigint, text)
    FROM PUBLIC;
GRANT EXECUTE ON FUNCTION
    crear_pedido(bigint, plan_pago, bigint, numeric),
    registrar_pago(bigint, tipo_pago, numeric, text, text, text),
    confirmar_pago(bigint, bigint), rechazar_pago(bigint, bigint),
    avanzar_produccion(bigint, bigint), entregar_pedido(bigint, bigint),
    cancelar_pedido(bigint, bigint, text)
    TO pool_app;

-- La historia del negocio solo se escribe a través de las funciones
REVOKE INSERT, UPDATE ON pedido, pedido_item, pedido_item_opcion, pago, pedido_historial, cancelacion
    FROM pool_app;

-- Usuarios: la aplicación registra y edita datos, pero nunca el rol
REVOKE INSERT, UPDATE ON usuario FROM pool_app;
GRANT INSERT (nombre, correo, password_hash, telefono, fecha_nacimiento, acepto_terminos_en) ON usuario TO pool_app;
GRANT UPDATE (nombre, correo, password_hash, telefono, fecha_nacimiento, activo)              ON usuario TO pool_app;


-- ===================== supabase/90_cerrar_api.sql =====================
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


-- ===================== db/08_conectar_pagina.sql =====================
-- Migración 002 · 2026-12-07 · Conecta la página con la base (fase 1)
--
-- Qué agrega:
--   1. Lo que la página ya maneja y la base no tenía: etiquetas y orden de los filtros,
--      varias categorías/materiales/colores por producto, disponibilidad, configuración
--      de la portada y del porcentaje de anticipo.
--   2. Cuentas con Supabase Auth: cada usuario de Supabase se liga a una fila de "usuario".
--   3. La API de la página: funciones api_* (lo único que el navegador puede llamar).
--      Leer el catálogo es público; editarlo exige sesión de administrador.
--   4. Almacenamiento de fotos de productos (bucket "productos" de Supabase Storage).
--
-- Se puede correr más de una vez sin daño. Las partes de Supabase (auth, storage, roles
-- anon/authenticated) solo se aplican si existen, así que también corre en la base local.

-- =====================================================================================
-- 1. Esquema
-- =====================================================================================

-- Filtros: "nombre" es el valor que usa la página; "etiqueta" es el texto que se muestra
ALTER TABLE categoria ADD COLUMN IF NOT EXISTS etiqueta   text;
ALTER TABLE categoria ADD COLUMN IF NOT EXISTS orden      smallint NOT NULL DEFAULT 0;
ALTER TABLE categoria ADD COLUMN IF NOT EXISTS en_filtros boolean  NOT NULL DEFAULT true;
ALTER TABLE material  ADD COLUMN IF NOT EXISTS etiqueta   text;
ALTER TABLE material  ADD COLUMN IF NOT EXISTS orden      smallint NOT NULL DEFAULT 0;
ALTER TABLE material  ADD COLUMN IF NOT EXISTS en_filtros boolean  NOT NULL DEFAULT true;
ALTER TABLE color     ADD COLUMN IF NOT EXISTS etiqueta   text;
ALTER TABLE color     ADD COLUMN IF NOT EXISTS orden      smallint NOT NULL DEFAULT 0;
ALTER TABLE color     ADD COLUMN IF NOT EXISTS en_filtros boolean  NOT NULL DEFAULT true;

-- Opciones del filtro "Disponibilidad" (Entrega inmediata, Sobre pedido, ...)
CREATE TABLE IF NOT EXISTS disponibilidad (
    id          smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre      text NOT NULL,
    etiqueta    text,
    orden       smallint NOT NULL DEFAULT 0,
    en_filtros  boolean  NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX IF NOT EXISTS disponibilidad_nombre_uq ON disponibilidad (lower(nombre));

-- Disponibilidad que muestra cada producto (texto libre: la página permite "Otro")
ALTER TABLE producto ADD COLUMN IF NOT EXISTS disponibilidad text NOT NULL DEFAULT 'Sobre pedido';

-- Un producto puede estar en varias categorías y tener varios materiales y colores.
-- producto.categoria_id sigue siendo la categoría principal (la primera).
CREATE TABLE IF NOT EXISTS producto_categoria (
    producto_id   bigint   NOT NULL REFERENCES producto ON DELETE CASCADE,
    categoria_id  smallint NOT NULL REFERENCES categoria,
    orden         smallint NOT NULL DEFAULT 0,
    PRIMARY KEY (producto_id, categoria_id)
);
CREATE TABLE IF NOT EXISTS producto_material (
    producto_id  bigint   NOT NULL REFERENCES producto ON DELETE CASCADE,
    material_id  smallint NOT NULL REFERENCES material,
    orden        smallint NOT NULL DEFAULT 0,
    PRIMARY KEY (producto_id, material_id)
);
CREATE TABLE IF NOT EXISTS producto_color (
    producto_id  bigint   NOT NULL REFERENCES producto ON DELETE CASCADE,
    color_id     smallint NOT NULL REFERENCES color,
    orden        smallint NOT NULL DEFAULT 0,
    PRIMARY KEY (producto_id, color_id)
);

-- Ajustes del sitio que edita el administrador (portada, % de anticipo)
CREATE TABLE IF NOT EXISTS configuracion (
    clave            text PRIMARY KEY,
    valor            jsonb NOT NULL,
    actualizado_en   timestamptz NOT NULL DEFAULT now(),
    actualizado_por  bigint REFERENCES usuario
);

-- Cuentas: la contraseña ahora la guarda Supabase Auth
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS auth_id uuid;
ALTER TABLE usuario ALTER COLUMN password_hash DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS usuario_auth_id_uq ON usuario (auth_id) WHERE auth_id IS NOT NULL;

DO $$
BEGIN
    IF to_regclass('auth.users') IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuario_auth_id_fk') THEN
        ALTER TABLE usuario ADD CONSTRAINT usuario_auth_id_fk
            FOREIGN KEY (auth_id) REFERENCES auth.users (id) ON DELETE SET NULL;
    END IF;
END $$;

-- =====================================================================================
-- 2. Datos: igualar nombres con los que usa la página y llenar lo nuevo
-- =====================================================================================

UPDATE categoria SET nombre = 'Modulares'       WHERE nombre = 'Salas modulares';
UPDATE categoria SET nombre = 'Mesas de Centro' WHERE nombre = 'Mesas de centro';
UPDATE material  SET nombre = 'Piel Sintética'  WHERE nombre = 'Piel sintética';
UPDATE material  SET nombre = 'Cuero Natural'   WHERE nombre = 'Cuero natural';
UPDATE material  SET nombre = 'Madera'          WHERE nombre = 'Madera de roble';
UPDATE material  SET nombre = 'Tela'            WHERE nombre = 'Tela antiderrames';

UPDATE categoria c SET etiqueta = v.etiqueta, orden = v.orden
FROM (VALUES ('Sofás', 'Sofás (3 y 4 Plazas)', 0), ('Sillones', 'Sillones Individuales', 1),
             ('Modulares', 'Salas Modulares (L)', 2), ('Mesas de Centro', 'Mesas de Centro', 3)) v(nombre, etiqueta, orden)
WHERE c.nombre = v.nombre AND c.etiqueta IS NULL;

UPDATE material m SET etiqueta = v.etiqueta, orden = v.orden, en_filtros = v.en_filtros
FROM (VALUES ('Lino', 'Lino Transpirable', 0, true), ('Terciopelo', 'Terciopelo Premium', 1, true),
             ('Piel Sintética', 'Piel Sintética', 2, true), ('Cuero Natural', 'Cuero Natural', 3, true),
             ('Madera', 'Madera de Roble', 4, true), ('Tela', 'Tela Antiderrames', 5, false)) v(nombre, etiqueta, orden, en_filtros)
WHERE m.nombre = v.nombre AND m.etiqueta IS NULL;

UPDATE color c SET etiqueta = c.nombre, orden = v.orden
FROM (VALUES ('Blanco', 0), ('Gris', 1), ('Esmeralda', 2), ('Café', 3), ('Negro', 4)) v(nombre, orden)
WHERE c.nombre = v.nombre AND c.etiqueta IS NULL;

INSERT INTO disponibilidad (nombre, etiqueta, orden)
SELECT * FROM (VALUES ('Entrega inmediata', 'Entrega inmediata', 0),
                      ('Sobre pedido', 'Sobre pedido (Plan 80/20)', 1)) v
WHERE NOT EXISTS (SELECT 1 FROM disponibilidad);

-- Etiquetas de los productos del catálogo inicial (las mismas que tenía la página)
DO $$
DECLARE
    r record;
BEGIN
    IF EXISTS (SELECT 1 FROM producto_categoria) THEN
        RETURN;   -- ya se llenó antes
    END IF;
    FOR r IN SELECT * FROM (VALUES
        ('sofa-modular-oslo',   'Sofás',           'Lino',           'Blanco',    'Entrega inmediata'),
        ('sillon-nordico',      'Sillones',        'Terciopelo',     'Café',      'Entrega inmediata'),
        ('sofa-cama-piel',      'Sofás',           'Piel Sintética', 'Negro',     'Sobre pedido'),
        ('sillon-velvet',       'Sillones',        'Terciopelo',     'Esmeralda', 'Entrega inmediata'),
        ('sofa-seccional-gris', 'Modulares',       'Tela',           'Gris',      'Sobre pedido'),
        ('sofa-premium-cuero',  'Sofás',           'Cuero Natural',  'Café',      'Sobre pedido'),
        ('mesita-cafe-pool',    'Mesas de Centro', 'Madera',         'Café',      'Entrega inmediata')
    ) v(slug, cat, mat, col, disp)
    LOOP
        UPDATE producto SET disponibilidad = r.disp WHERE slug = r.slug;
        INSERT INTO producto_categoria (producto_id, categoria_id)
        SELECT p.id, c.id FROM producto p, categoria c WHERE p.slug = r.slug AND c.nombre = r.cat;
        INSERT INTO producto_material (producto_id, material_id)
        SELECT p.id, m.id FROM producto p, material m WHERE p.slug = r.slug AND m.nombre = r.mat;
        INSERT INTO producto_color (producto_id, color_id)
        SELECT p.id, c.id FROM producto p, color c WHERE p.slug = r.slug AND c.nombre = r.col;
    END LOOP;
    -- Cualquier otro producto: al menos su categoría principal
    INSERT INTO producto_categoria (producto_id, categoria_id)
    SELECT id, categoria_id FROM producto
    ON CONFLICT DO NOTHING;
END $$;

-- Portada y anticipo (mismo contenido que la página, con los id reales de la base)
INSERT INTO configuracion (clave, valor)
SELECT 'inicio', jsonb_build_object(
    'heroSlot1ProductId', (SELECT id FROM producto WHERE slug = 'sofa-premium-cuero'),
    'heroSlot2', jsonb_build_object(
        'title', 'Hecho en Querétaro', 'subtitle', 'Fabricación directa y artesanal.',
        'btnText', 'Conoce el taller',
        'img', 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&q=80&w=600'),
    'heroSlot3', jsonb_build_object(
        'title', 'Transparencia Total.',
        'subtitle', 'Trabajamos bajo un modelo 80/20. Asegura tu pedido con el 80% de anticipo y liquida el resto el día que lo recibes en tu hogar.',
        'btnText', 'Ver políticas de pago', 'img', ''),
    'heroSlot4ProductId', (SELECT id FROM producto WHERE slug = 'sillon-nordico'),
    'carouselProductIds', (SELECT jsonb_agg(p.id ORDER BY v.n) FROM producto p
                           JOIN (VALUES ('sillon-velvet', 1), ('sofa-modular-oslo', 2), ('sillon-nordico', 3),
                                        ('sofa-seccional-gris', 4), ('sofa-cama-piel', 5), ('sofa-premium-cuero', 6)) v(slug, n)
                             ON v.slug = p.slug))
ON CONFLICT (clave) DO NOTHING;

-- Copia de la portada original, para el botón "Restaurar" del administrador
INSERT INTO configuracion (clave, valor)
SELECT 'inicio_original', valor FROM configuracion WHERE clave = 'inicio'
ON CONFLICT (clave) DO NOTHING;

INSERT INTO configuracion (clave, valor) VALUES ('anticipo_pct', '80')
ON CONFLICT (clave) DO NOTHING;

-- =====================================================================================
-- 3. Cuentas: usuario de Supabase Auth  →  fila en "usuario"
-- =====================================================================================

-- auth.uid() existe en Supabase. En la base local no hay Auth: devuelve NULL.
CREATE OR REPLACE FUNCTION usuario_actual() RETURNS bigint
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_id bigint;
BEGIN
    IF to_regprocedure('auth.uid()') IS NULL THEN
        RETURN NULL;
    END IF;
    EXECUTE 'SELECT id FROM usuario WHERE activo AND auth_id = auth.uid()' INTO v_id;
    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION es_admin_actual() RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
    RETURN coalesce(es_admin(usuario_actual()), false);
END;
$$;

CREATE OR REPLACE FUNCTION exigir_admin() RETURNS bigint
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_id bigint := usuario_actual();
BEGIN
    IF v_id IS NULL OR NOT es_admin(v_id) THEN
        RAISE EXCEPTION 'Solo un administrador con sesión iniciada puede hacer esto'
              USING ERRCODE = '42501';
    END IF;
    RETURN v_id;
END;
$$;

-- Al registrarse alguien en Supabase Auth se crea (o se liga) su fila en "usuario".
-- Los datos vienen de lo que manda la página de registro (user_metadata).
CREATE OR REPLACE FUNCTION crear_usuario_desde_auth() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    m          jsonb := coalesce(NEW.raw_user_meta_data, '{}'::jsonb);
    v_tel      text  := nullif(regexp_replace(coalesce(m->>'telefono', ''), '[^0-9]', '', 'g'), '');
    v_nac      date;
    v_terminos timestamptz := CASE WHEN (m->>'terminos')::boolean THEN now() END;
BEGIN
    BEGIN
        v_nac := to_date(m->>'fecha_nacimiento', 'DD/MM/YYYY');
    EXCEPTION WHEN OTHERS THEN
        v_nac := NULL;
    END;

    -- Si ya existía la persona (por ejemplo, creada a mano), solo se liga
    UPDATE usuario SET auth_id = NEW.id
    WHERE lower(correo) = lower(NEW.email) AND auth_id IS NULL;
    IF FOUND THEN
        RETURN NEW;
    END IF;

    IF v_tel IS NULL OR v_nac IS NULL OR v_terminos IS NULL THEN
        -- Sin datos completos (por ejemplo, creado desde el panel de Supabase) no se crea
        -- el cliente; esa persona podrá entrar pero no comprar hasta completar su registro.
        RAISE NOTICE 'Usuario % sin datos completos de registro: no se creó su fila en usuario', NEW.email;
        RETURN NEW;
    END IF;

    INSERT INTO usuario (nombre, correo, telefono, fecha_nacimiento, acepto_terminos_en, auth_id)
    VALUES (coalesce(nullif(trim(m->>'nombre'), ''), split_part(NEW.email, '@', 1)),
            NEW.email, v_tel, v_nac, v_terminos, NEW.id);
    RETURN NEW;
END;
$$;

DO $$
BEGIN
    -- En Supabase no somos dueños de auth.users: se puede crear el trigger, pero no borrarlo.
    -- Por eso solo se crea si no existe (la función sí se actualiza con CREATE OR REPLACE).
    IF to_regclass('auth.users') IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM pg_trigger
                       WHERE tgname = 'pool_crear_usuario' AND tgrelid = to_regclass('auth.users')) THEN
        EXECUTE 'CREATE TRIGGER pool_crear_usuario AFTER INSERT ON auth.users
                 FOR EACH ROW EXECUTE FUNCTION public.crear_usuario_desde_auth()';
    END IF;
END $$;

-- =====================================================================================
-- 4. Formato de la página: producto como lo usa app.js
-- =====================================================================================

CREATE OR REPLACE FUNCTION producto_json(p_id bigint) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
    SELECT jsonb_build_object(
        'id',           p.id,
        'name',         p.nombre,
        'desc',         coalesce(p.descripcion, ''),
        'price',        p.precio_base,
        'img',          img.lista->>0,
        'images',       coalesce(img.lista, '[]'::jsonb),
        'category',     coalesce(cat.texto, ''),
        'categories',   coalesce(cat.lista, '[]'::jsonb),
        'material',     coalesce(mat.texto, ''),
        'materials',    coalesce(mat.lista, '[]'::jsonb),
        'color',        coalesce(col.texto, ''),
        'colors',       coalesce(col.lista, '[]'::jsonb),
        'availability', p.disponibilidad,
        'customSections', coalesce(sec.lista, '[]'::jsonb)
    )
    FROM producto p
    LEFT JOIN LATERAL (SELECT jsonb_agg(url ORDER BY orden, id) AS lista
                       FROM producto_imagen WHERE producto_id = p.id) img ON true
    LEFT JOIN LATERAL (SELECT jsonb_agg(c.nombre ORDER BY pc.orden, c.id) AS lista,
                              string_agg(c.nombre, ', ' ORDER BY pc.orden, c.id) AS texto
                       FROM producto_categoria pc JOIN categoria c ON c.id = pc.categoria_id
                       WHERE pc.producto_id = p.id) cat ON true
    LEFT JOIN LATERAL (SELECT jsonb_agg(m.nombre ORDER BY pm.orden, m.id) AS lista,
                              string_agg(m.nombre, ', ' ORDER BY pm.orden, m.id) AS texto
                       FROM producto_material pm JOIN material m ON m.id = pm.material_id
                       WHERE pm.producto_id = p.id) mat ON true
    LEFT JOIN LATERAL (SELECT jsonb_agg(c.nombre ORDER BY pc.orden, c.id) AS lista,
                              string_agg(c.nombre, ', ' ORDER BY pc.orden, c.id) AS texto
                       FROM producto_color pc JOIN color c ON c.id = pc.color_id
                       WHERE pc.producto_id = p.id) col ON true
    LEFT JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object('title', g.nombre, 'options', g.opciones) ORDER BY g.grupo_id) AS lista
        FROM (SELECT po.grupo_id, go.nombre,
                     jsonb_agg(jsonb_build_object('label', o.nombre, 'extra', po.precio_extra)
                               ORDER BY po.es_predeterminada DESC, po.precio_extra, o.id) AS opciones
              FROM producto_opcion po
              JOIN opcion o        ON o.id = po.opcion_id
              JOIN grupo_opcion go ON go.id = po.grupo_id
              WHERE po.producto_id = p.id AND po.activo
              GROUP BY po.grupo_id, go.nombre) g
    ) sec ON true
    WHERE p.id = p_id;
$$;

CREATE OR REPLACE FUNCTION sesion_json(p_usuario_id bigint) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = public, pg_temp AS $$
    SELECT jsonb_build_object(
        'id',        'USR-' || u.id,
        'username',  'USR-' || u.id,
        'name',      u.nombre,
        'email',     u.correo,
        'phone',     coalesce(u.telefono, ''),
        'birthdate', coalesce(to_char(u.fecha_nacimiento, 'DD/MM/YYYY'), ''),
        'role',      CASE WHEN u.rol = 'admin' THEN 'admin' ELSE 'user' END
    )
    FROM usuario u WHERE u.id = p_usuario_id;
$$;

-- Busca por valor (sin importar mayúsculas) o lo crea. Para categorías, materiales,
-- colores, grupos y opciones que el administrador escribe en la página.
CREATE OR REPLACE FUNCTION slug_de(p_texto text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
    SELECT trim(BOTH '-' FROM regexp_replace(
               translate(lower(p_texto), 'áéíóúüñàèìòù', 'aeiouunaeiou'),
               '[^a-z0-9]+', '-', 'g'));
$$;

CREATE OR REPLACE FUNCTION categoria_id_de(p_nombre text) RETURNS smallint
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
    v_id smallint;
BEGIN
    SELECT id INTO v_id FROM categoria WHERE lower(nombre) = lower(trim(p_nombre));
    IF v_id IS NULL THEN
        INSERT INTO categoria (nombre, slug, etiqueta, en_filtros)
        VALUES (trim(p_nombre), slug_de(p_nombre) || '-' || (SELECT count(*) + 1 FROM categoria),
                trim(p_nombre), false)
        RETURNING id INTO v_id;
    END IF;
    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION material_id_de(p_nombre text) RETURNS smallint
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
    v_id smallint;
BEGIN
    SELECT id INTO v_id FROM material WHERE lower(nombre) = lower(trim(p_nombre));
    IF v_id IS NULL THEN
        INSERT INTO material (nombre, etiqueta, en_filtros) VALUES (trim(p_nombre), trim(p_nombre), false)
        RETURNING id INTO v_id;
    END IF;
    RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION color_id_de(p_nombre text, p_hex text DEFAULT NULL) RETURNS smallint
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE
    v_id  smallint;
    v_hex text := CASE WHEN p_hex ~ '^#[0-9A-Fa-f]{6}$' THEN p_hex ELSE '#9CA3AF' END;
BEGIN
    SELECT id INTO v_id FROM color WHERE lower(nombre) = lower(trim(p_nombre));
    IF v_id IS NULL THEN
        INSERT INTO color (nombre, hex, etiqueta, en_filtros) VALUES (trim(p_nombre), v_hex, trim(p_nombre), false)
        RETURNING id INTO v_id;
    END IF;
    RETURN v_id;
END;
$$;

-- Lista de textos de un arreglo JSON, sin vacíos ni repetidos, en su orden
CREATE OR REPLACE FUNCTION textos_de(p jsonb) RETURNS TABLE (texto text, orden integer)
LANGUAGE sql IMMUTABLE AS $$
    SELECT texto, orden
    FROM (SELECT DISTINCT ON (lower(trim(t))) trim(t) AS texto, n::integer AS orden
          FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p) = 'array' THEN p ELSE '[]'::jsonb END)
               WITH ORDINALITY AS x(t, n)
          WHERE trim(t) <> ''
          ORDER BY lower(trim(t)), n) s
    ORDER BY orden;
$$;

-- =====================================================================================
-- 5. API de la página (lo único que puede llamar el navegador)
-- =====================================================================================

-- Todo lo que la página necesita al abrir: productos, filtros, portada, anticipo y sesión
CREATE OR REPLACE FUNCTION api_catalogo() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_usuario bigint := usuario_actual();
BEGIN
    RETURN jsonb_build_object(
        'productos', coalesce((SELECT jsonb_agg(producto_json(id) ORDER BY id) FROM producto WHERE activo), '[]'::jsonb),
        'filtros', jsonb_build_object(
            'categories', coalesce((SELECT jsonb_agg(jsonb_build_object('label', coalesce(etiqueta, nombre), 'value', nombre) ORDER BY orden, id)
                                    FROM categoria WHERE en_filtros), '[]'::jsonb),
            'materials', coalesce((SELECT jsonb_agg(jsonb_build_object('label', coalesce(etiqueta, nombre), 'value', nombre) ORDER BY orden, id)
                                   FROM material WHERE en_filtros), '[]'::jsonb),
            'colors', coalesce((SELECT jsonb_agg(jsonb_build_object('label', coalesce(etiqueta, nombre), 'value', nombre, 'hex', hex) ORDER BY orden, id)
                                FROM color WHERE en_filtros), '[]'::jsonb),
            'availabilities', coalesce((SELECT jsonb_agg(jsonb_build_object('label', coalesce(etiqueta, nombre), 'value', nombre) ORDER BY orden, id)
                                        FROM disponibilidad WHERE en_filtros), '[]'::jsonb)),
        'inicio', (SELECT valor FROM configuracion WHERE clave = 'inicio'),
        'anticipo_pct', coalesce((SELECT (valor #>> '{}')::integer FROM configuracion WHERE clave = 'anticipo_pct'), 80),
        'sesion', CASE WHEN v_usuario IS NOT NULL THEN sesion_json(v_usuario) END
    );
END;
$$;

-- Crea o actualiza un producto con el formato de la página. Devuelve el producto guardado
-- (con su id real si era nuevo).
CREATE OR REPLACE FUNCTION api_guardar_producto(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_admin   bigint := exigir_admin();
    v_id      bigint;
    v_nombre  text    := trim(coalesce(p->>'name', ''));
    v_precio  numeric := (p->>'price')::numeric;
    v_cats    jsonb   := CASE WHEN jsonb_typeof(p->'categories') = 'array' THEN p->'categories'
                              ELSE to_jsonb(string_to_array(coalesce(p->>'category', ''), ', ')) END;
    v_mats    jsonb   := CASE WHEN jsonb_typeof(p->'materials') = 'array' THEN p->'materials'
                              ELSE to_jsonb(string_to_array(coalesce(p->>'material', ''), ', ')) END;
    v_cols    jsonb   := CASE WHEN jsonb_typeof(p->'colors') = 'array' THEN p->'colors'
                              ELSE to_jsonb(string_to_array(coalesce(p->>'color', ''), ', ')) END;
    v_imgs    jsonb   := CASE WHEN jsonb_typeof(p->'images') = 'array' AND jsonb_array_length(p->'images') > 0 THEN p->'images'
                              WHEN coalesce(p->>'img', '') <> '' THEN jsonb_build_array(p->>'img')
                              ELSE '[]'::jsonb END;
    v_cat_principal smallint;
    v_sec     jsonb;
    v_opt     jsonb;
    v_grupo   smallint;
    v_opcion  bigint;
    v_n_opt   integer;
    v_activas bigint[] := '{}';
BEGIN
    IF v_nombre = '' THEN
        RAISE EXCEPTION 'El producto necesita un nombre';
    END IF;
    IF v_precio IS NULL OR v_precio <= 0 THEN
        RAISE EXCEPTION 'El precio debe ser mayor a 0';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM textos_de(v_cats)) THEN
        RAISE EXCEPTION 'Elige al menos una categoría';
    END IF;

    SELECT categoria_id_de(texto) INTO v_cat_principal FROM textos_de(v_cats) ORDER BY orden LIMIT 1;

    -- ¿Existe? (los productos nuevos llegan con un id temporal de la página)
    IF (p->>'id') ~ '^[0-9]+$' AND length(p->>'id') <= 12 THEN
        SELECT id INTO v_id FROM producto WHERE id = (p->>'id')::bigint;
    END IF;

    IF v_id IS NULL THEN
        INSERT INTO producto (categoria_id, nombre, slug, descripcion, precio_base, disponibilidad)
        VALUES (v_cat_principal, v_nombre, 'tmp-' || gen_random_uuid(), nullif(trim(p->>'desc'), ''), v_precio,
                coalesce(nullif(trim(p->>'availability'), ''), 'Sobre pedido'))
        RETURNING id INTO v_id;
    ELSE
        UPDATE producto
        SET categoria_id = v_cat_principal, nombre = v_nombre, descripcion = nullif(trim(p->>'desc'), ''),
            precio_base = v_precio, activo = true,
            disponibilidad = coalesce(nullif(trim(p->>'availability'), ''), 'Sobre pedido')
        WHERE id = v_id;
    END IF;
    UPDATE producto SET slug = slug_de(v_nombre) || '-' || v_id WHERE id = v_id;

    -- Etiquetas
    DELETE FROM producto_categoria WHERE producto_id = v_id;
    INSERT INTO producto_categoria (producto_id, categoria_id, orden)
    SELECT v_id, categoria_id_de(texto), orden FROM textos_de(v_cats) ON CONFLICT DO NOTHING;

    DELETE FROM producto_material WHERE producto_id = v_id;
    INSERT INTO producto_material (producto_id, material_id, orden)
    SELECT v_id, material_id_de(texto), orden FROM textos_de(v_mats) ON CONFLICT DO NOTHING;

    DELETE FROM producto_color WHERE producto_id = v_id;
    INSERT INTO producto_color (producto_id, color_id, orden)
    SELECT v_id, color_id_de(texto), orden FROM textos_de(v_cols) ON CONFLICT DO NOTHING;

    -- Fotos
    DELETE FROM producto_imagen WHERE producto_id = v_id;
    INSERT INTO producto_imagen (producto_id, url, orden)
    SELECT v_id, texto, orden - 1 FROM textos_de(v_imgs);

    -- Secciones personalizables  →  grupo_opcion / opcion / producto_opcion.
    -- Las opciones que ya no vienen se desactivan (no se borran: pueden estar en carritos).
    UPDATE producto_opcion SET es_predeterminada = false WHERE producto_id = v_id;
    FOR v_sec IN SELECT value FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p->'customSections') = 'array'
                                                             THEN p->'customSections' ELSE '[]'::jsonb END)
    LOOP
        CONTINUE WHEN coalesce(trim(v_sec->>'title'), '') = '';
        SELECT id INTO v_grupo FROM grupo_opcion WHERE lower(nombre) = lower(trim(v_sec->>'title'));
        IF v_grupo IS NULL THEN
            INSERT INTO grupo_opcion (nombre) VALUES (trim(v_sec->>'title')) RETURNING id INTO v_grupo;
        END IF;

        v_n_opt := 0;
        FOR v_opt IN SELECT value FROM jsonb_array_elements(CASE WHEN jsonb_typeof(v_sec->'options') = 'array'
                                                                 THEN v_sec->'options' ELSE '[]'::jsonb END)
        LOOP
            CONTINUE WHEN coalesce(trim(v_opt->>'label'), '') = '';
            SELECT id INTO v_opcion FROM opcion WHERE grupo_id = v_grupo AND lower(nombre) = lower(trim(v_opt->>'label'));
            IF v_opcion IS NULL THEN
                INSERT INTO opcion (grupo_id, nombre) VALUES (v_grupo, trim(v_opt->>'label')) RETURNING id INTO v_opcion;
            END IF;
            CONTINUE WHEN v_opcion = ANY (v_activas);   -- repetida en la misma sección

            INSERT INTO producto_opcion (producto_id, opcion_id, grupo_id, precio_extra, es_predeterminada, activo)
            VALUES (v_id, v_opcion, v_grupo, greatest(coalesce((v_opt->>'extra')::numeric, 0), 0), v_n_opt = 0, true)
            ON CONFLICT (producto_id, opcion_id) DO UPDATE
            SET precio_extra = EXCLUDED.precio_extra, es_predeterminada = EXCLUDED.es_predeterminada, activo = true;

            v_activas := v_activas || v_opcion;
            v_n_opt := v_n_opt + 1;
        END LOOP;
        v_grupo := NULL;
        v_opcion := NULL;
    END LOOP;
    UPDATE producto_opcion SET activo = false
    WHERE producto_id = v_id AND NOT (opcion_id = ANY (v_activas));

    RETURN producto_json(v_id);
END;
$$;

-- "Eliminar" un producto lo oculta del catálogo: los pedidos que ya lo tienen lo conservan
CREATE OR REPLACE FUNCTION api_eliminar_producto(p jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_admin bigint := exigir_admin();
BEGIN
    IF NOT ((p->>'id') ~ '^[0-9]+$') THEN
        RETURN;   -- era un producto que nunca llegó a guardarse
    END IF;
    UPDATE producto SET activo = false WHERE id = (p->>'id')::bigint;
END;
$$;

-- Guarda las listas de filtros tal como las deja el administrador (orden incluido).
-- Lo que se quita de la lista solo deja de mostrarse en filtros.
CREATE OR REPLACE FUNCTION api_guardar_filtros(p jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_admin bigint := exigir_admin();
    r       record;
    v_ids   smallint[];
BEGIN
    -- Categorías
    v_ids := '{}';
    FOR r IN SELECT value AS o, n FROM jsonb_array_elements(coalesce(p->'categories', '[]')) WITH ORDINALITY x(value, n)
             WHERE coalesce(trim(value->>'value'), '') <> '' LOOP
        v_ids := v_ids || categoria_id_de(r.o->>'value');
        UPDATE categoria SET etiqueta = coalesce(nullif(trim(r.o->>'label'), ''), nombre), orden = r.n, en_filtros = true
        WHERE id = v_ids[array_length(v_ids, 1)];
    END LOOP;
    UPDATE categoria SET en_filtros = false WHERE NOT (id = ANY (v_ids));

    -- Materiales
    v_ids := '{}';
    FOR r IN SELECT value AS o, n FROM jsonb_array_elements(coalesce(p->'materials', '[]')) WITH ORDINALITY x(value, n)
             WHERE coalesce(trim(value->>'value'), '') <> '' LOOP
        v_ids := v_ids || material_id_de(r.o->>'value');
        UPDATE material SET etiqueta = coalesce(nullif(trim(r.o->>'label'), ''), nombre), orden = r.n, en_filtros = true
        WHERE id = v_ids[array_length(v_ids, 1)];
    END LOOP;
    UPDATE material SET en_filtros = false WHERE NOT (id = ANY (v_ids));

    -- Colores
    v_ids := '{}';
    FOR r IN SELECT value AS o, n FROM jsonb_array_elements(coalesce(p->'colors', '[]')) WITH ORDINALITY x(value, n)
             WHERE coalesce(trim(value->>'value'), '') <> '' LOOP
        v_ids := v_ids || color_id_de(r.o->>'value', r.o->>'hex');
        UPDATE color SET etiqueta = coalesce(nullif(trim(r.o->>'label'), ''), nombre), orden = r.n, en_filtros = true,
                         hex = CASE WHEN r.o->>'hex' ~ '^#[0-9A-Fa-f]{6}$' THEN r.o->>'hex' ELSE hex END
        WHERE id = v_ids[array_length(v_ids, 1)];
    END LOOP;
    UPDATE color SET en_filtros = false WHERE NOT (id = ANY (v_ids));

    -- Disponibilidad
    v_ids := '{}';
    FOR r IN SELECT value AS o, n FROM jsonb_array_elements(coalesce(p->'availabilities', '[]')) WITH ORDINALITY x(value, n)
             WHERE coalesce(trim(value->>'value'), '') <> '' LOOP
        INSERT INTO disponibilidad (nombre, etiqueta, orden, en_filtros)
        VALUES (trim(r.o->>'value'), coalesce(nullif(trim(r.o->>'label'), ''), trim(r.o->>'value')), r.n, true)
        ON CONFLICT ((lower(nombre))) DO UPDATE
        SET etiqueta = EXCLUDED.etiqueta, orden = EXCLUDED.orden, en_filtros = true;
        v_ids := v_ids || (SELECT id FROM disponibilidad WHERE lower(nombre) = lower(trim(r.o->>'value')));
    END LOOP;
    UPDATE disponibilidad SET en_filtros = false WHERE NOT (id = ANY (v_ids));
END;
$$;

CREATE OR REPLACE FUNCTION api_guardar_inicio(p jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_admin bigint := exigir_admin();
BEGIN
    IF jsonb_typeof(p) <> 'object' THEN
        RAISE EXCEPTION 'Configuración de portada inválida';
    END IF;
    INSERT INTO configuracion (clave, valor, actualizado_en, actualizado_por)
    VALUES ('inicio', p, now(), v_admin)
    ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, actualizado_en = now(), actualizado_por = v_admin;
END;
$$;

CREATE OR REPLACE FUNCTION api_restaurar_inicio() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_admin bigint := exigir_admin();
    v_valor jsonb  := (SELECT valor FROM configuracion WHERE clave = 'inicio_original');
BEGIN
    PERFORM api_guardar_inicio(v_valor);
    RETURN v_valor;
END;
$$;

CREATE OR REPLACE FUNCTION api_guardar_anticipo(p jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_admin bigint  := exigir_admin();
    v_pct   integer := round((p->>'pct')::numeric);
BEGIN
    IF v_pct IS NULL OR v_pct < 1 OR v_pct > 100 THEN
        RAISE EXCEPTION 'El anticipo debe estar entre 1 y 100 %%';
    END IF;
    INSERT INTO configuracion (clave, valor, actualizado_en, actualizado_por)
    VALUES ('anticipo_pct', to_jsonb(v_pct), now(), v_admin)
    ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, actualizado_en = now(), actualizado_por = v_admin;
    RETURN v_pct;
END;
$$;

-- El cliente actualiza sus propios datos (el correo y la contraseña los maneja Supabase Auth)
CREATE OR REPLACE FUNCTION api_actualizar_perfil(p jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_usuario bigint := usuario_actual();
    v_tel     text   := regexp_replace(coalesce(p->>'phone', ''), '[^0-9]', '', 'g');
    v_nac     date;
BEGIN
    IF v_usuario IS NULL THEN
        RAISE EXCEPTION 'Inicia sesión para editar tu perfil' USING ERRCODE = '42501';
    END IF;
    IF coalesce(p->>'birthdate', '') <> '' THEN
        BEGIN
            v_nac := to_date(p->>'birthdate', 'DD/MM/YYYY');
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'Fecha de nacimiento inválida (usa dd/mm/aaaa)';
        END;
    END IF;
    IF v_tel <> '' AND v_tel !~ '^[0-9]{10}$' THEN
        RAISE EXCEPTION 'El teléfono debe tener 10 dígitos';
    END IF;

    UPDATE usuario
    SET nombre           = coalesce(nullif(trim(p->>'name'), ''), nombre),
        telefono         = coalesce(nullif(v_tel, ''), telefono),
        fecha_nacimiento = coalesce(v_nac, fecha_nacimiento)
    WHERE id = v_usuario;

    RETURN sesion_json(v_usuario);
END;
$$;

-- =====================================================================================
-- 6. Permisos: el navegador solo puede llamar las funciones api_*
-- =====================================================================================

-- Ninguna función nueva queda abierta a todos por defecto
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION
    usuario_actual(), es_admin_actual(), exigir_admin(), crear_usuario_desde_auth(),
    producto_json(bigint), sesion_json(bigint), slug_de(text),
    categoria_id_de(text), material_id_de(text), color_id_de(text, text), textos_de(jsonb),
    api_catalogo(), api_guardar_producto(jsonb), api_eliminar_producto(jsonb),
    api_guardar_filtros(jsonb), api_guardar_inicio(jsonb), api_restaurar_inicio(),
    api_guardar_anticipo(jsonb), api_actualizar_perfil(jsonb)
FROM PUBLIC;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        GRANT EXECUTE ON FUNCTION api_catalogo() TO anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        GRANT EXECUTE ON FUNCTION
            api_catalogo(), api_guardar_producto(jsonb), api_eliminar_producto(jsonb),
            api_guardar_filtros(jsonb), api_guardar_inicio(jsonb), api_restaurar_inicio(),
            api_guardar_anticipo(jsonb), api_actualizar_perfil(jsonb),
            es_admin_actual()            -- lo usa la regla de subida de fotos
        TO authenticated;
    END IF;
END $$;

-- Tablas nuevas: mismas reglas que las demás (RLS activo, acceso solo para pool_app)
DO $$
DECLARE
    t text;
BEGIN
    FOREACH t IN ARRAY ARRAY['disponibilidad', 'producto_categoria', 'producto_material', 'producto_color', 'configuracion'] LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pool_app') THEN
            EXECUTE format('DROP POLICY IF EXISTS pool_app_acceso ON public.%I', t);
            EXECUTE format('CREATE POLICY pool_app_acceso ON public.%I TO pool_app USING (true) WITH CHECK (true)', t);
            EXECUTE format('GRANT SELECT, INSERT, UPDATE ON public.%I TO pool_app', t);
        END IF;
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
            EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
        END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pool_app') THEN
        GRANT DELETE ON producto_categoria, producto_material, producto_color TO pool_app;
        GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO pool_app;
    END IF;
END $$;

-- =====================================================================================
-- 7. Fotos de productos (Supabase Storage): lectura pública, subida solo para admin
-- =====================================================================================
DO $$
BEGIN
    IF to_regclass('storage.buckets') IS NULL THEN
        RETURN;   -- base local: no hay Storage
    END IF;
    INSERT INTO storage.buckets (id, name, public) VALUES ('productos', 'productos', true)
    ON CONFLICT (id) DO UPDATE SET public = true;

    EXECUTE 'DROP POLICY IF EXISTS pool_admin_sube_fotos ON storage.objects';
    EXECUTE 'DROP POLICY IF EXISTS pool_admin_cambia_fotos ON storage.objects';
    EXECUTE 'DROP POLICY IF EXISTS pool_admin_borra_fotos ON storage.objects';
    EXECUTE $p$CREATE POLICY pool_admin_sube_fotos ON storage.objects FOR INSERT TO authenticated
               WITH CHECK (bucket_id = 'productos' AND public.es_admin_actual())$p$;
    EXECUTE $p$CREATE POLICY pool_admin_cambia_fotos ON storage.objects FOR UPDATE TO authenticated
               USING (bucket_id = 'productos' AND public.es_admin_actual())$p$;
    EXECUTE $p$CREATE POLICY pool_admin_borra_fotos ON storage.objects FOR DELETE TO authenticated
               USING (bucket_id = 'productos' AND public.es_admin_actual())$p$;
END $$;

-- Fin de la instalación en Supabase
COMMIT;

\echo
\echo 'Instalación terminada. Ahora corre las pruebas (README, sección "Supabase").'
