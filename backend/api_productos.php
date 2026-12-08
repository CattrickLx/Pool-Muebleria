<?php
// backend/api_productos.php - API CRUD con PDO y Sentencias Preparadas
header('Content-Type: application/json; charset=utf-8');
require_once 'Conexion.php';

$db  = new Conexion();
$pdo = $db->conectar();

// Guarda imágenes subidas desde el modal (Base64) como archivos .jpg reales
function guardarImagenSiEsBase64(string $img): string {
    if (str_starts_with($img, 'data:image/')) {
        $carpeta = dirname(__DIR__) . '/uploads';
        if (!is_dir($carpeta)) {
            mkdir($carpeta, 0777, true);
        }
        $partes = explode(',', $img, 2);
        if (count($partes) === 2) {
            $binario = base64_decode($partes[1]);
            if ($binario !== false) {
                $nombreArchivo = 'prod_' . uniqid() . '.jpg';
                file_put_contents($carpeta . '/' . $nombreArchivo, $binario);
                return 'uploads/' . $nombreArchivo;
            }
        }
    }
    return $img ?: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&q=80&w=600';
}

// Busca o crea la categoría en la tabla `categoria` y devuelve su ID
function resolverCategoriaId(PDO $pdo, string $nombreCat): ?int {
    $primera = trim(explode(',', $nombreCat)[0] ?? '');
    if ($primera === '') return null;

    $stmt = $pdo->prepare("SELECT id FROM categoria WHERE LOWER(nombre) = LOWER(:nombre) LIMIT 1");
    $stmt->execute([':nombre' => $primera]);
    $row = $stmt->fetch();
    if ($row) return (int)$row['id'];

    $slug = strtolower(trim(preg_replace('/[^A-Za-z0-9-]+/', '-', $primera), '-')) . '-' . rand(10, 99);
    $ins = $pdo->prepare("INSERT INTO categoria (nombre, slug) VALUES (:nombre, :slug)");
    $ins->execute([':nombre' => $primera, ':slug' => $slug]);
    return (int)$pdo->lastInsertId();
}

$metodo = $_SERVER['REQUEST_METHOD'];

try {
    // ==========================================================
    // READ (GET): Consultar todos los productos desde MySQL
    // ==========================================================
    if ($metodo === 'GET') {
        $sql = "SELECT p.id, p.nombre, p.descripcion, p.precio, p.stock,
                       COALESCE(c.nombre, 'Sofás') AS categoria,
                       p.material, p.color, p.disponibilidad, p.imagen_url, p.fecha_creacion
                FROM productos p
                LEFT JOIN categoria c ON p.categoria_id = c.id
                WHERE p.activo = 1
                ORDER BY p.id ASC";
        $stmt = $pdo->prepare($sql);
        $stmt->execute();
        $filas = $stmt->fetchAll();

        $productos = array_map(function ($r) {
            return [
                'id'             => (int)$r['id'],
                'name'           => $r['nombre'],
                'desc'           => $r['descripcion'],
                'price'          => (float)$r['precio'],
                'stock'          => (int)$r['stock'],
                'category'       => $r['categoria'],
                'categories'     => array_values(array_filter(array_map('trim', explode(',', $r['categoria'])))),
                'material'       => $r['material'] ?? '',
                'materials'      => array_values(array_filter(array_map('trim', explode(',', $r['material'] ?? '')))),
                'color'          => $r['color'] ?? '',
                'colors'         => array_values(array_filter(array_map('trim', explode(',', $r['color'] ?? '')))),
                'availability'   => $r['disponibilidad'] ?? 'Sobre pedido',
                'img'            => $r['imagen_url'],
                'images'         => [$r['imagen_url']],
                'fecha_creacion' => $r['fecha_creacion']
            ];
        }, $filas);

        echo json_encode(['ok' => true, 'productos' => $productos], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // ==========================================================
    // CREATE, UPDATE, DELETE (POST con JSON)
    // ==========================================================
    if ($metodo === 'POST') {
        $input  = json_decode(file_get_contents('php://input'), true) ?? [];
        $accion = $input['accion'] ?? '';

        // --- CREATE ---
        if ($accion === 'crear') {
            $nombre         = trim($input['name'] ?? '');
            $descripcion    = trim($input['desc'] ?? '');
            $precio         = (float)($input['price'] ?? 0);
            $stock          = (int)($input['stock'] ?? 5);
            $categoriaId    = resolverCategoriaId($pdo, $input['category'] ?? '');
            $material       = trim($input['material'] ?? 'Lino') ?: 'Lino';
            $color          = trim($input['color'] ?? 'Blanco') ?: 'Blanco';
            $disponibilidad = ($input['availability'] ?? '') === 'Entrega inmediata' ? 'Entrega inmediata' : 'Sobre pedido';
            $imagenUrl      = guardarImagenSiEsBase64($input['img'] ?? '');
            $slug           = strtolower(trim(preg_replace('/[^A-Za-z0-9-]+/', '-', $nombre), '-')) . '-' . time();

            $sql = "INSERT INTO productos (categoria_id, nombre, slug, descripcion, precio, stock, material, color, disponibilidad, imagen_url)
                    VALUES (:cat_id, :nombre, :slug, :desc, :precio, :stock, :material, :color, :disp, :img)";
            $stmt = $pdo->prepare($sql);
            $stmt->execute([
                ':cat_id'   => $categoriaId,
                ':nombre'   => $nombre,
                ':slug'     => $slug,
                ':desc'     => $descripcion,
                ':precio'   => $precio,
                ':stock'    => $stock,
                ':material' => $material,
                ':color'    => $color,
                ':disp'     => $disponibilidad,
                ':img'      => $imagenUrl
            ]);

            echo json_encode(['ok' => true, 'id' => (int)$pdo->lastInsertId()], JSON_UNESCAPED_UNICODE);
            exit;
        }

        // --- UPDATE ---
        if ($accion === 'actualizar') {
            $id             = (int)($input['id'] ?? 0);
            $nombre         = trim($input['name'] ?? '');
            $descripcion    = trim($input['desc'] ?? '');
            $precio         = (float)($input['price'] ?? 0);
            $stock          = (int)($input['stock'] ?? 5);
            $categoriaId    = resolverCategoriaId($pdo, $input['category'] ?? '');
            $material       = trim($input['material'] ?? 'Lino') ?: 'Lino';
            $color          = trim($input['color'] ?? 'Blanco') ?: 'Blanco';
            $disponibilidad = ($input['availability'] ?? '') === 'Entrega inmediata' ? 'Entrega inmediata' : 'Sobre pedido';
            $imagenUrl      = guardarImagenSiEsBase64($input['img'] ?? '');

            $sql = "UPDATE productos
                    SET categoria_id = :cat_id,
                        nombre = :nombre,
                        descripcion = :desc,
                        precio = :precio,
                        stock = :stock,
                        material = :material,
                        color = :color,
                        disponibilidad = :disp,
                        imagen_url = :img
                    WHERE id = :id";
            $stmt = $pdo->prepare($sql);
            $stmt->execute([
                ':cat_id'   => $categoriaId,
                ':nombre'   => $nombre,
                ':desc'     => $descripcion,
                ':precio'   => $precio,
                ':stock'    => $stock,
                ':material' => $material,
                ':color'    => $color,
                ':disp'     => $disponibilidad,
                ':img'      => $imagenUrl,
                ':id'       => $id
            ]);

            echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
            exit;
        }

        // --- DELETE ---
        if ($accion === 'eliminar') {
            $id = (int)($input['id'] ?? 0);
            $stmt = $pdo->prepare("DELETE FROM productos WHERE id = :id");
            $stmt->execute([':id' => $id]);

            echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
            exit;
        }

        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Acción no válida']);
    }
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}
?>