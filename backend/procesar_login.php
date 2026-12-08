<?php
// backend/procesar_login.php
require_once 'Conexion.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: ../login.html');
    exit;
}

// Configurar cookie de sesión segura (HttpOnly y SameSite)
session_set_cookie_params([
    'lifetime' => 0,
    'path'     => '/',
    'httponly' => true,
    'samesite' => 'Lax'
]);
session_start();

// 1. Validación en el Servidor (Validación Dual)
$correo   = strtolower(trim($_POST['correo'] ?? ''));
$password = $_POST['password'] ?? '';

if ($correo === '' || $password === '') {
    header('Location: ../login.html?error=campos_vacios');
    exit;
}
if (!filter_var($correo, FILTER_VALIDATE_EMAIL) || preg_match('/[<>"\';]/', $correo)) {
    header('Location: ../login.html?error=correo_invalido');
    exit;
}
if (strlen($password) < 8) {
    header('Location: ../login.html?error=credenciales');
    exit;
}

try {
    $db  = new Conexion();
    $pdo = $db->conectar();

    // 2. Consulta preparada para obtener el usuario por correo
    $stmt = $pdo->prepare("SELECT id, codigo_publico, nombre, correo, password_hash, rol FROM usuario WHERE correo = :correo AND activo = 1 LIMIT 1");
    $stmt->execute([':correo' => $correo]);
    $usuario = $stmt->fetch();

    // 3. Verificación del hash BCRYPT
    if (!$usuario || !password_verify($password, $usuario['password_hash'])) {
        header('Location: ../login.html?error=credenciales');
        exit;
    }

    // 4. Inicializar variables de sesión seguras y regenerar ID (anti Session Fixation)
    session_regenerate_id(true);
    $_SESSION['usuario_id']     = (int) $usuario['id'];
    $_SESSION['codigo_publico'] = $usuario['codigo_publico'];
    $_SESSION['nombre']         = $usuario['nombre'];
    $_SESSION['correo']         = $usuario['correo'];
    $_SESSION['rol']            = $usuario['rol'];

    // Redirigir según el rol
    if ($usuario['rol'] === 'admin') {
        header('Location: ../admin_crud.php');
    } else {
        header('Location: ../index.html?login=ok');
    }
    exit;

} catch (PDOException $e) {
    header('Location: ../login.html?error=servidor');
    exit;
}
?>