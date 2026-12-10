<?php
// backend/procesar_registro.php
require_once 'Conexion.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: ../registro.html');
    exit;
}

// 1. Recibir y sanitizar datos
$nombre          = trim($_POST['nombre'] ?? '');
$correo          = trim($_POST['correo'] ?? '');
$password        = $_POST['password'] ?? '';
$confirmPassword = $_POST['confirm_password'] ?? '';
$telefono        = trim($_POST['telefono'] ?? '');
$fechaRaw        = trim($_POST['fecha_nacimiento'] ?? '');

// 2. Validación en el servidor
if ($nombre === '' || !filter_var($correo, FILTER_VALIDATE_EMAIL)) {
    header('Location: ../registro.html?error=' . urlencode('Nombre o correo electrónico inválidos.'));
    exit;
}

if (strlen($password) < 8 || $password !== $confirmPassword) {
    header('Location: ../registro.html?error=' . urlencode('La contraseña debe tener al menos 8 caracteres y coincidir.'));
    exit;
}

// Convertir fecha dd/mm/aaaa a YYYY-MM-DD para MySQL (si ya viene en YYYY-MM-DD la respeta)
$fechaMySQL = null;
if (preg_match('/^(\d{2})\/(\d{2})\/(\d{4})$/', $fechaRaw, $m)) {
    $fechaMySQL = "{$m[3]}-{$m[2]}-{$m[1]}";
} elseif (preg_match('/^\d{4}-\d{2}-\d{2}$/', $fechaRaw)) {
    $fechaMySQL = $fechaRaw;
}

$db  = new Conexion();
$pdo = $db->conectar();

try {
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

    header('Location: ../index.html?msg=registrado');
    exit;

} catch (PDOException $e) {
    header('Location: ../registro.html?error=' . urlencode('Error al registrar usuario: ' . $e->getMessage()));
    exit;
}
?>