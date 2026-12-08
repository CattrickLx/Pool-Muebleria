<?php
// backend/Conexion.php

class Conexion {
    // En InfinityFree solo reemplazas estos 4 valores por los de tu panel
    private string $host;
    private string $db_name;
    private string $username;
    private string $password;
    private string $charset = 'utf8mb4';
    private ?PDO $pdo = null;

   public function __construct() {
        $this->host     = getenv('DB_HOST') ?: 'sql108.infinityfree.com';
        $this->db_name  = getenv('DB_NAME') ?: 'if0_43641274_pool';
        $this->username = getenv('DB_USER') ?: 'if0_43641274';
        $this->password = getenv('DB_PASSWORD') ?: 'S9UHtMxKVcP';
    }

    public function conectar(): PDO {
        if ($this->pdo !== null) {
            return $this->pdo;
        }

        $dsn = "mysql:host={$this->host};dbname={$this->db_name};charset={$this->charset}";

        $opciones = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false, // Sentencias preparadas reales (anti SQLi)
        ];

        try {
            $this->pdo = new PDO($dsn, $this->username, $this->password, $opciones);
            return $this->pdo;
        } catch (PDOException $e) {
            die("Error de conexión con la base de datos: " . $e->getMessage());
        }
    }
}
?>