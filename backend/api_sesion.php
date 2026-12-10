<?php
// backend/api_sesion.php — API JSON para el menú "Mi Cuenta" de la barra superior
header('Content-Type: application/json; charset=utf-8');

if (session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'httponly' => true,
        'samesite' => 'Lax'
    ]);
    session_start();
}

require_once 'Conexion.php';

$accion = $_GET['accion'] ?? $_POST['accion'] ?? 'estado';

// 1. Consultar si hay sesión activa en el servidor
if ($accion === 'estado') {
    if (isset($_SESSION['usuario_id'])) {
        echo json_encode([
            'autenticado' => true,
            'usuario' => [
                'id'            => $_SESSION['usuario_id'],
                'codigoPublico' => $_SESSION['codigo_publico'] ?? '',
                'nombre'        => $_SESSION['nombre'] ?? '',
                'correo'        => $_SESSION['correo'] ?? '',
                'rol'           => $_SESSION['rol'] ?? 'cliente'
            ]
        ]);
    } else {
        echo json_encode(['autenticado' => false]);
    }
    exit;
}

// 2. Iniciar sesión contra la tabla usuario de MySQL
if ($accion === 'login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $correo   = trim($_POST['correo'] ?? '');
    $password = $_POST['password'] ?? '';

    if (!filter_var($correo, FILTER_VALIDATE_EMAIL) || $password === '') {
        echo json_encode(['ok' => false, 'mensaje' => 'Correo o contraseña incorrectos.']);
        exit;
    }

    try {
        $db  = new Conexion();
        $pdo = $db->conectar();

        $stmt = $pdo->prepare("SELECT id, codigo_publico, nombre, correo, password_hash, rol, activo FROM usuario WHERE correo = :correo LIMIT 1");
        $stmt->execute([':correo' => $correo]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user || (int)$user['activo'] !== 1 || !password_verify($password, $user['password_hash'])) {
            echo json_encode(['ok' => false, 'mensaje' => 'Correo o contraseña incorrectos.']);
            exit;
        }

        session_regenerate_id(true);
        $_SESSION['usuario_id']     = $user['id'];
        $_SESSION['codigo_publico'] = $user['codigo_publico'];
        $_SESSION['nombre']         = $user['nombre'];
        $_SESSION['correo']         = $user['correo'];
        $_SESSION['rol']            = $user['rol'];

        echo json_encode([
            'ok' => true,
            'usuario' => [
                'id'            => $user['id'],
                'codigoPublico' => $user['codigo_publico'],
                'nombre'        => $user['nombre'],
                'correo'        => $user['correo'],
                'rol'           => $user['rol']
            ]
        ]);
    } catch (Exception $e) {
        echo json_encode(['ok' => false, 'mensaje' => 'Error de conexión con la base de datos.']);
    }
    exit;
}

// 3. Cerrar sesión
if ($accion === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
    }
    session_destroy();
    echo json_encode(['ok' => true]);
    exit;
}
?>