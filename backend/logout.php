<?php
// backend/logout.php
session_start();

// 1. Vaciar todas las variables de sesión en el servidor
$_SESSION = [];

// 2. Eliminar la cookie de sesión en el navegador del cliente
if (ini_get("session.use_cookies")) {
    $params = session_get_cookie_params();
    setcookie(
        session_name(),
        '',
        time() - 42000,
        $params["path"],
        $params["domain"],
        $params["secure"],
        $params["httponly"]
    );
}

// 3. Destruir la sesión completamente
session_destroy();

header('Location: ../login.html?msg=sesion_cerrada');
exit;
?>