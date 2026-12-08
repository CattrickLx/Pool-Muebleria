<?php
// backend/verificar_sesion.php
if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'httponly' => true,
        'samesite' => 'Lax'
    ]);
    session_start();
}

// Si no existe sesión activa o no tiene rol de administrador, se bloquea el acceso
if (!isset($_SESSION['usuario_id']) || ($_SESSION['rol'] ?? '') !== 'admin') {
    session_unset();
    header('Location: login.html?error=acceso_denegado');
    exit;
}
?>