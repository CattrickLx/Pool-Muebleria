<?php
// admin_crud.php - Controlador y Vista CRUD protegida por sesión (Práctica 01 y 02)
require_once 'backend/verificar_sesion.php';
require_once 'backend/Conexion.php';

$db  = new Conexion();
$pdo = $db->conectar();

$mensaje = $_GET['msg'] ?? '';
$tipoMsg = $_GET['tipo'] ?? 'exito';
$productoEditar = null;

// ==========================================================
// 1. CONTROLADORES CRUD (CREATE, UPDATE, DELETE)
//    Todos protegidos con Sentencias Preparadas (PDO)
// ==========================================================
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $accion = $_POST['accion'] ?? '';

    try {
        // --- CREATE (Crear registro) ---
        if ($accion === 'crear') {
            $nombre         = trim($_POST['nombre']);
            $descripcion    = trim($_POST['descripcion']);
            $precio         = (float) $_POST['precio'];
            $stock          = (int) $_POST['stock'];
            $material       = trim($_POST['material'] ?: 'Lino');
            $color          = trim($_POST['color'] ?: 'Blanco');
            $disponibilidad = $_POST['disponibilidad'] ?? 'Sobre pedido';
            $slug           = strtolower(trim(preg_replace('/[^A-Za-z0-9-]+/', '-', $nombre), '-')) . '-' . time();

            $sql = "INSERT INTO productos (nombre, slug, descripcion, precio, stock, material, color, disponibilidad)
                    VALUES (:nombre, :slug, :descripcion, :precio, :stock, :material, :color, :disponibilidad)";
            $stmt = $pdo->prepare($sql);
            $stmt->execute([
                ':nombre'         => $nombre,
                ':slug'           => $slug,
                ':descripcion'    => $descripcion,
                ':precio'         => $precio,
                ':stock'          => $stock,
                ':material'       => $material,
                ':color'          => $color,
                ':disponibilidad' => $disponibilidad,
            ]);

            header("Location: admin_crud.php?msg=" . urlencode("Producto '{$nombre}' agregado correctamente.") . "&tipo=exito");
            exit;
        }

        // --- UPDATE (Actualizar registro) ---
        if ($accion === 'actualizar') {
            $id             = (int) $_POST['id'];
            $nombre         = trim($_POST['nombre']);
            $descripcion    = trim($_POST['descripcion']);
            $precio         = (float) $_POST['precio'];
            $stock          = (int) $_POST['stock'];
            $material       = trim($_POST['material'] ?: 'Lino');
            $color          = trim($_POST['color'] ?: 'Blanco');
            $disponibilidad = $_POST['disponibilidad'] ?? 'Sobre pedido';

            $sql = "UPDATE productos
                    SET nombre = :nombre,
                        descripcion = :descripcion,
                        precio = :precio,
                        stock = :stock,
                        material = :material,
                        color = :color,
                        disponibilidad = :disponibilidad
                    WHERE id = :id";
            $stmt = $pdo->prepare($sql);
            $stmt->execute([
                ':nombre'         => $nombre,
                ':descripcion'    => $descripcion,
                ':precio'         => $precio,
                ':stock'          => $stock,
                ':material'       => $material,
                ':color'          => $color,
                ':disponibilidad' => $disponibilidad,
                ':id'             => $id,
            ]);

            header("Location: admin_crud.php?msg=" . urlencode("Producto #{$id} actualizado correctamente.") . "&tipo=exito");
            exit;
        }

        // --- DELETE (Eliminar registro) ---
        if ($accion === 'eliminar') {
            $id = (int) $_POST['id'];

            $sql = "DELETE FROM productos WHERE id = :id";
            $stmt = $pdo->prepare($sql);
            $stmt->execute([':id' => $id]);

            header("Location: admin_crud.php?msg=" . urlencode("Producto #{$id} eliminado de la base de datos.") . "&tipo=exito");
            exit;
        }
    } catch (PDOException $e) {
        header("Location: admin_crud.php?msg=" . urlencode("Error en BD: " . $e->getMessage()) . "&tipo=error");
        exit;
    }
}

// ==========================================================
// 2. CARGAR PRODUCTO PARA EDITAR (Si se presionó "Editar")
// ==========================================================
if (isset($_GET['editar'])) {
    $idEditar = (int) $_GET['editar'];
    $stmtEdit = $pdo->prepare("SELECT * FROM productos WHERE id = :id");
    $stmtEdit->execute([':id' => $idEditar]);
    $productoEditar = $stmtEdit->fetch();
}

// ==========================================================
// 3. READ (Leer todos los registros para la tabla dinámica)
// ==========================================================
$stmtListar = $pdo->prepare("SELECT id, nombre, descripcion, precio, stock, material, color, disponibilidad, fecha_creacion FROM productos ORDER BY id DESC");
$stmtListar->execute();
$productos = $stmtListar->fetchAll();
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Panel CRUD de Productos | Pool Mueblería</title>
    <link rel="stylesheet" href="estilos.css">
    <script src="https://cdn.tailwindcss.com"></script>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
    <script>
        tailwind.config = {
            theme: {
                extend: {
                    fontFamily: { sans: ['Inter', 'sans-serif'] },
                    colors: {
                        'pool-cafe': '#3E2723',
                        'pool-bg': '#F5F5F7',
                        'pool-dark': '#1C1C1E',
                        'pool-card': '#FFFFFF'
                    }
                }
            }
        }
    </script>
</head>
<body class="bg-pool-bg text-pool-dark font-sans antialiased min-h-screen py-10 px-4 md:px-8">

    <div class="max-w-6xl mx-auto space-y-8">

        <!-- ENCABEZADO -->
        <header class="bg-white/85 backdrop-blur-xl border border-white/60 rounded-[2rem] shadow-sm px-6 md:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
                <p class="text-[11px] font-bold uppercase tracking-widest text-pool-cafe">Pool Mueblería • Backend PHP + MySQL</p>
                <h1 class="text-2xl md:text-3xl font-semibold tracking-tight text-pool-dark">Gestión de Productos (CRUD)</h1>
            </div>
            <div class="flex flex-wrap items-center gap-3">
                <span class="text-xs font-medium bg-[#F5F5F7] text-gray-600 px-3.5 py-1.5 rounded-full border border-gray-200">
                    Admin: <strong><?= htmlspecialchars($_SESSION['nombre'] ?? 'Administrador') ?></strong>
                </span>
                <a href="index.html" class="px-4 py-2 rounded-full border border-pool-cafe text-pool-cafe text-xs font-semibold hover:bg-gray-50 transition">
                    ← Volver a la tienda
                </a>
                <a href="backend/logout.php" class="px-4 py-2 rounded-full bg-red-50 hover:bg-red-600 text-red-600 hover:text-white text-xs font-semibold transition">
                    Cerrar sesión
                </a>
            </div>
        </header>

        <!-- MENSAJE DE CONFIRMACIÓN / ERROR -->
        <?php if ($mensaje): ?>
            <div class="rounded-2xl px-5 py-3.5 text-sm font-medium border flex items-center justify-between <?= $tipoMsg === 'error' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-emerald-50 border-emerald-200 text-emerald-700' ?>">
                <span><?= htmlspecialchars($mensaje) ?></span>
                <a href="admin_crud.php" class="text-xs underline ml-4">Cerrar</a>
            </div>
        <?php endif; ?>

        <!-- FORMULARIO CREATE / UPDATE -->
        <section class="bg-white rounded-[2rem] border border-gray-200/80 shadow-sm p-6 md:p-8">
            <div class="flex items-center justify-between mb-6 pb-4 border-b border-gray-100">
                <div>
                    <h2 class="text-lg font-semibold text-pool-dark">
                        <?= $productoEditar ? "Editar Producto #{$productoEditar['id']}" : "Registrar Nuevo Producto" ?>
                    </h2>
                    <p class="text-xs text-gray-500 mt-0.5">
                        <?= $productoEditar ? "Modifica los campos y guarda los cambios en MySQL." : "Completa los datos para insertar un nuevo mueble en db_sistema_u4." ?>
                    </p>
                </div>
                <?php if ($productoEditar): ?>
                    <a href="admin_crud.php" class="text-xs font-semibold text-gray-500 hover:text-pool-cafe underline">Cancelar edición</a>
                <?php endif; ?>
            </div>

            <form method="POST" action="admin_crud.php" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <input type="hidden" name="accion" value="<?= $productoEditar ? 'actualizar' : 'crear' ?>">
                <?php if ($productoEditar): ?>
                    <input type="hidden" name="id" value="<?= (int)$productoEditar['id'] ?>">
                <?php endif; ?>

                <div>
                    <label class="block text-xs font-semibold text-pool-dark mb-1.5">Nombre del producto *</label>
                    <input type="text" name="nombre" required
                           value="<?= htmlspecialchars($productoEditar['nombre'] ?? '') ?>"
                           placeholder="Ej. Sofá Modular Roma"
                           class="w-full bg-[#F5F5F7]/80 border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-pool-cafe">
                </div>

                <div>
                    <label class="block text-xs font-semibold text-pool-dark mb-1.5">Precio (MXN) *</label>
                    <input type="number" name="precio" required min="1" step="0.01"
                           value="<?= htmlspecialchars($productoEditar['precio'] ?? '') ?>"
                           placeholder="Ej. 14500.00"
                           class="w-full bg-[#F5F5F7]/80 border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-pool-cafe">
                </div>

                <div>
                    <label class="block text-xs font-semibold text-pool-dark mb-1.5">Stock disponible *</label>
                    <input type="number" name="stock" required min="0" step="1"
                           value="<?= htmlspecialchars($productoEditar['stock'] ?? '5') ?>"
                           placeholder="Ej. 5"
                           class="w-full bg-[#F5F5F7]/80 border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-pool-cafe">
                </div>

                <div class="md:col-span-2 lg:col-span-3">
                    <label class="block text-xs font-semibold text-pool-dark mb-1.5">Descripción *</label>
                    <input type="text" name="descripcion" required
                           value="<?= htmlspecialchars($productoEditar['descripcion'] ?? '') ?>"
                           placeholder="Ej. Lino beige • 3 Plazas con cojines desmontables"
                           class="w-full bg-[#F5F5F7]/80 border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-pool-cafe">
                </div>

                <div>
                    <label class="block text-xs font-semibold text-pool-dark mb-1.5">Material</label>
                    <input type="text" name="material"
                           value="<?= htmlspecialchars($productoEditar['material'] ?? 'Lino') ?>"
                           placeholder="Ej. Lino, Terciopelo..."
                           class="w-full bg-[#F5F5F7]/80 border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-pool-cafe">
                </div>

                <div>
                    <label class="block text-xs font-semibold text-pool-dark mb-1.5">Color</label>
                    <input type="text" name="color"
                           value="<?= htmlspecialchars($productoEditar['color'] ?? 'Blanco') ?>"
                           placeholder="Ej. Blanco, Café, Esmeralda..."
                           class="w-full bg-[#F5F5F7]/80 border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-pool-cafe">
                </div>

                <div>
                    <label class="block text-xs font-semibold text-pool-dark mb-1.5">Disponibilidad</label>
                    <?php $dispActual = $productoEditar['disponibilidad'] ?? 'Sobre pedido'; ?>
                    <select name="disponibilidad" class="w-full bg-[#F5F5F7]/80 border border-gray-200 rounded-2xl px-4 py-2.5 text-sm outline-none focus:bg-white focus:border-pool-cafe cursor-pointer">
                        <option value="Entrega inmediata" <?= $dispActual === 'Entrega inmediata' ? 'selected' : '' ?>>Entrega inmediata</option>
                        <option value="Sobre pedido" <?= $dispActual === 'Sobre pedido' ? 'selected' : '' ?>>Sobre pedido</option>
                    </select>
                </div>

                <div class="md:col-span-2 lg:col-span-3 flex justify-end pt-2">
                    <button type="submit" style="width: auto; border-radius: 9999px; padding: 12px 28px;" class="bg-pool-cafe text-white text-sm font-semibold hover:opacity-90 transition shadow-md cursor-pointer">
                        <?= $productoEditar ? 'Guardar cambios' : '+ Agregar producto' ?>
                    </button>
                </div>
            </form>
        </section>

        <!-- TABLA HTML DINÁMICA (READ + BOTONES UPDATE / DELETE) -->
        <section class="bg-white rounded-[2rem] border border-gray-200/80 shadow-sm overflow-hidden">
            <div class="px-6 md:px-8 py-5 border-b border-gray-100 flex items-center justify-between">
                <div>
                    <h2 class="text-lg font-semibold text-pool-dark">Registros en Base de Datos</h2>
                    <p class="text-xs text-gray-500 mt-0.5">Consulta en tiempo real desde la tabla <code>productos</code>.</p>
                </div>
                <span class="text-xs font-semibold bg-[#F5F5F7] text-pool-cafe px-3 py-1 rounded-full">
                    <?= count($productos) ?> registros
                </span>
            </div>

            <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-sm">
                    <thead>
                        <tr class="bg-[#F5F5F7]/80 text-[11px] uppercase tracking-wider text-gray-500 border-b border-gray-200">
                            <th class="py-3.5 px-5 font-semibold">ID</th>
                            <th class="py-3.5 px-5 font-semibold">Nombre</th>
                            <th class="py-3.5 px-5 font-semibold">Descripción</th>
                            <th class="py-3.5 px-5 font-semibold">Precio</th>
                            <th class="py-3.5 px-5 font-semibold">Stock</th>
                            <th class="py-3.5 px-5 font-semibold">Fecha creación</th>
                            <th class="py-3.5 px-5 font-semibold text-right">Acciones</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-gray-100">
                        <?php if (empty($productos)): ?>
                            <tr>
                                <td colspan="7" class="py-10 text-center text-gray-400 text-sm">
                                    No hay productos registrados en la base de datos.
                                </td>
                            </tr>
                        <?php else: ?>
                            <?php foreach ($productos as $p): ?>
                                <tr class="hover:bg-[#F5F5F7]/50 transition">
                                    <td class="py-3.5 px-5 font-mono text-xs text-gray-500">#<?= (int)$p['id'] ?></td>
                                    <td class="py-3.5 px-5 font-semibold text-pool-dark"><?= htmlspecialchars($p['nombre']) ?></td>
                                    <td class="py-3.5 px-5 text-gray-600 text-xs max-w-xs truncate"><?= htmlspecialchars($p['descripcion']) ?></td>
                                    <td class="py-3.5 px-5 font-semibold text-pool-cafe">$<?= number_format((float)$p['precio'], 2) ?></td>
                                    <td class="py-3.5 px-5">
                                        <span class="inline-block px-2.5 py-0.5 rounded-full text-xs font-medium <?= $p['stock'] > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600' ?>">
                                            <?= (int)$p['stock'] ?> uds.
                                        </span>
                                    </td>
                                    <td class="py-3.5 px-5 text-xs text-gray-500"><?= htmlspecialchars($p['fecha_creacion']) ?></td>
                                    <td class="py-3.5 px-5 text-right whitespace-nowrap">
                                        <div class="inline-flex items-center gap-2">
                                            <a href="admin_crud.php?editar=<?= (int)$p['id'] ?>"
                                               class="px-3.5 py-1.5 rounded-full bg-[#F5F5F7] hover:bg-pool-cafe hover:text-white text-pool-dark text-xs font-semibold transition">
                                                Editar
                                            </a>
                                            <form method="POST" action="admin_crud.php" class="inline"
                                                  onsubmit="return confirm('¿Estás seguro de eliminar el producto <?= htmlspecialchars(addslashes($p['nombre'])) ?>? Esta acción no se puede deshacer.');">
                                                <input type="hidden" name="accion" value="eliminar">
                                                <input type="hidden" name="id" value="<?= (int)$p['id'] ?>">
                                                <button type="submit" style="width: auto; padding: 6px 14px; border-radius: 9999px;"
                                                        class="bg-red-50 hover:bg-red-600 text-red-600 hover:text-white text-xs font-semibold transition cursor-pointer">
                                                    Eliminar
                                                </button>
                                            </form>
                                        </div>
                                    </td>
                                </tr>
                            <?php endforeach; ?>
                        <?php endif; ?>
                    </tbody>
                </table>
            </div>
        </section>

    </div>
</body>
</html>