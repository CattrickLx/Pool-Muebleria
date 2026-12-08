#!/usr/bin/env bash
# Arma supabase/instalar_supabase.sql juntando los archivos de db/ con los ajustes
# para Supabase. Córrelo cada vez que cambies algo en db/ o en supabase/.
# Uso:  ./scripts/generar_supabase.sh
set -euo pipefail
cd "$(dirname "$0")/.."

salida=supabase/instalar_supabase.sql
{
    cat supabase/00_inicio.sql
    for f in db/01_esquema.sql db/02_funciones.sql db/03_vistas_app.sql; do
        printf '\n-- ===================== %s =====================\n' "$f"
        cat "$f"
    done
    printf '\n-- ===================== supabase/04_roles.sql =====================\n'
    cat supabase/04_roles.sql
    for f in db/05_catalogo.sql db/06_datos_prueba.sql; do
        printf '\n-- ===================== %s =====================\n' "$f"
        cat "$f"
    done
    # La migración trae su propio BEGIN/COMMIT; aquí ya estamos dentro de una transacción
    printf '\n-- ===================== db/07_correcciones_001.sql =====================\n'
    sed -e '/^BEGIN;$/d' -e '/^COMMIT;$/d' db/07_correcciones_001.sql
    # Primero se cierra toda la API y después 08 abre solo las funciones api_*
    printf '\n-- ===================== supabase/90_cerrar_api.sql =====================\n'
    cat supabase/90_cerrar_api.sql
    printf '\n-- ===================== db/08_conectar_pagina.sql =====================\n'
    sed -e '/^BEGIN;$/d' -e '/^COMMIT;$/d' db/08_conectar_pagina.sql
    cat supabase/99_fin.sql
} > "$salida"

echo "Generado: $salida ($(wc -l < "$salida") líneas)"
