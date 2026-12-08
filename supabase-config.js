/* ==========================================================================
   Conexión de la página con Supabase
   - url: la dirección del proyecto (Project Settings → Data API, o el botón Connect).
   - key: la clave PÚBLICA "publishable" (empieza con sb_publishable_) o la "anon"
     (Project Settings → API Keys).
   Esta clave puede estar en la página: la base solo deja que el navegador llame las
   funciones api_* y revisa quién tiene sesión. NUNCA pongas aquí la clave secreta
   (sb_secret_... o service_role): esa da control total de la base.
   ========================================================================== */
window.POOL_SUPABASE = {
    url: 'https://lsrbkqgmzrnsesajpblq.supabase.co',
    key: 'sb_publishable_9SV9tc00OMSWi6_D5lVEog_R7YfJnLb'
};
