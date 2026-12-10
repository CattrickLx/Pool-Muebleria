<?php
// backend/Conexion.php — Detecta automáticamente Local (XAMPP) vs Producción (InfinityFree)
class Conexion {
    private $host;
    private $db_name;
    private $username;
    private $password;

    public function __construct() {
        $servidor = $_SERVER['HTTP_HOST'] ?? 'localhost';
        $esLocal  = (
            strpos($servidor, 'localhost') !== false ||
            strpos($servidor, '127.0.0.1') !== false
        );

        if ($esLocal) {
            // Entorno Local (XAMPP)
            $this->host     = 'localhost';
            $this->db_name  = 'db_sistema_u4';
            $this->username = 'root';
            $this->password = '';
        } else {
            // Entorno en Línea (InfinityFree)
            $this->host     = getenv('DB_HOST')     ?: 'sql108.infinityfree.com';
            $this->db_name  = getenv('DB_NAME')     ?: 'if0_43641274_pool';
            $this->username = getenv('DB_USER')     ?: 'if0_43641274';
            $this->password = getenv('DB_PASSWORD') ?: 'S9UHtMxKVcP';
        }
    }

    public function conectar() {
        try {
            $dsn = "mysql:host={$this->host};dbname={$this->db_name};charset=utf8mb4";
            $pdo = new PDO($dsn, $this->username, $this->password);
            $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
            return $pdo;
        } catch (PDOException $e) {
            die("Error de conexión con la base de datos: " . $e->getMessage());
        }
    }
}
?>