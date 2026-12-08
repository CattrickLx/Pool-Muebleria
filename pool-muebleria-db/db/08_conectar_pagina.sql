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
BEGIN;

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

COMMIT;
