<?php
// backend/procesar_registro.php
require_once 'Conexion.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: ../registro.html');
    exit;
}

// 1. Sanitización y captura de datos
$nombre      = trim(strip_tags($_POST['nombre'] ?? ''));
$correo      = strtolower(trim($_POST['correo'] ?? ''));
$password    = $_POST['password'] ?? '';
$confirmPass = $_POST['confirm_password'] ?? $password;
$telefono    = preg_replace('/\D/', '', $_POST['telefono'] ?? '');
$fechaRaw    = trim($_POST['fecha_nacimiento'] ?? '');

// 2. Validación en el Servidor (independiente de JavaScript)
$errores = [];

if ($nombre === '' || strlen($nombre) < 3 || preg_match('/[<>{}"\';]/', $nombre)) {
    $errores[] = 'Nombre inválido o con caracteres no permitidos.';
}
if (!filter_var($correo, FILTER_VALIDATE_EMAIL)) {
    $errores[] = 'Formato de correo electrónico inválido.';
}
if (!preg_match('/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/', $password)) {
    $errores[] = 'La contraseña debe tener mínimo 8 caracteres, mayúscula, minúscula y número.';
}
if ($password !== $confirmPass) {
    $errores[] = 'Las contraseñas no coinciden.';
}
if ($telefono !== '' && !preg_match('/^\d{10}$/', $telefono)) {
    $errores[] = 'El teléfono debe tener exactamente 10 dígitos.';
}

// Convertir fecha dd/mm/aaaa (del formulario) a YYYY-MM-DD para MySQL
$fechaMySQL = null;
if (preg_match('/^(\d{2})\/(\d{2})\/(\d{4})$/', $fechaRaw, $m)) {
    $fechaMySQL = "{$m[3]}-{$m[2]}-{$m[1]}";
} elseif (preg_match('/^\d{4}-\d{2}-\d{2}$/', $fechaRaw)) {
    $fechaMySQL = $fechaRaw;
}

if (!empty($errores)) {
    header('Location: ../registro.html?error=' . urlencode(implode(' ', $errores)));
    exit;
}

try {
    $db  = new Conexion();
    $pdo = $db->conectar();

    // Verificar si el correo ya existe
    $stmtCheck = $pdo->prepare("SELECT id FROM usuario WHERE correo = :correo LIMIT 1");
    $stmtCheck->execute([':correo' => $correo]);
    if ($stmtCheck->fetch()) {
        header('Location: ../registro.html?error=' . urlencode('Este correo ya está registrado.'));
        exit;
    }

    // 3. Hashing criptográfico robusto con BCRYPT (nunca texto plano)
    $passwordHash  = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
    $codigoPublico = 'USR-' . rand(1002, 9999);

    // 4. Inserción segura con Sentencias Preparadas
    $sql = "INSERT INTO usuario (codigo_publico, nombre, correo, password_hash, telefono, fecha_nacimiento, rol, acepto_terminos_en)
            VALUES (:codigo, :nombre, :correo, :hash, :tel, :fecha, 'cliente', NOW())";
    $stmt = $pdo->prepare($sql);
    $stmt->execute([
        ':codigo' => $codigoPublico,
        ':nombre' => $nombre,
        ':correo' => $correo,
        ':hash'   => $passwordHash,
        ':tel'    => $telefono ?: null,
        ':fecha'  => $fechaMySQL
    ]);

    header('Location: ../login.html?msg=registrado');
    exit;

} catch (PDOException $e) {
    header('Location: ../registro.html?error=' . urlencode('Error al registrar usuario: ' . $e->getMessage()));
    exit;
}
?>