<?php
// ============================================================
//  Savoria PHP Backend — front controller (XAMPP / MySQL)
//  Drop-in replacement for the Node/SSMS server.
//
//  All routes from server.js are implemented here with PDO
//  (mysqli-compatible MySQL connection in db.php).
// ============================================================
require __DIR__ . '/db.php';

// ─── CORS (mirrors server.js) ────────────────────────────────
$origin         = $_SERVER['HTTP_ORIGIN'] ?? '';
$allowedOrigin  = getenv('ALLOWED_ORIGIN') ?: '';
$originAllowed  = false;
if ($origin === '') {
    $originAllowed = true;
} elseif (preg_match('#^https?://(localhost|127\.0\.0\.1)(:\d+)?$#', $origin)) {
    $originAllowed = true;
} elseif ($allowedOrigin && $origin === $allowedOrigin) {
    $originAllowed = true;
}
if ($originAllowed && $origin !== '') {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Credentials: true');
}
header('Access-Control-Allow-Methods: GET,POST,PATCH,PUT,DELETE,OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-Admin-Token, Authorization');
header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// ─── Helpers ────────────────────────────────────────────────
function json_out($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function err(string $msg, int $code = 500): void { json_out(['error' => $msg], $code); }
function body(): array {
    static $b = null;
    if ($b !== null) return $b;
    $raw = file_get_contents('php://input');
    $b   = $raw ? (json_decode($raw, true) ?: []) : [];
    return $b;
}
function require_admin(): void {
    $expected = getenv('ADMIN_API_TOKEN') ?: '';
    if ($expected === '') err('Admin API not configured. Set ADMIN_API_TOKEN env var.', 503);
    $got = $_SERVER['HTTP_X_ADMIN_TOKEN'] ?? '';
    if (!hash_equals($expected, $got)) err('Unauthorized', 401);
}
function format_order(array $row, array $itemRows): array {
    return [
        'id'            => $row['order_id'],
        'orderId'       => $row['order_id'],
        'userId'        => $row['user_id']        !== null ? (int)$row['user_id']        : null,
        'customerEmail' => $row['customer_email'],
        'customerName'  => $row['customer_name'],
        'restaurant'    => $row['resolved_restaurant_name'] ?? $row['restaurant'],
        'restaurantId'  => $row['restaurant_id']  !== null ? (int)$row['restaurant_id']  : null,
        'address'       => $row['address'],
        'payment'       => $row['payment_method'] ?? 'cash',
        'paymentStatus' => $row['payment_status'] ?? null,
        'subtotal'      => (float)$row['subtotal'],
        'deliveryFee'   => (float)$row['delivery_fee'],
        'total'         => (float)$row['total'],
        'status'        => $row['status'],
        'statusStep'    => (int)$row['status_step'],
        'deliveryType'  => $row['delivery_type'] ?: 'Delivery',
        'rider'         => $row['rider_name'] ?: ($row['rider'] ?: 'Marcus R.'),
        'reviewed'      => (bool)$row['reviewed'],
        'date'          => $row['order_date'],
        'placedAt'      => $row['placed_at'],
        'deliveredAt'   => $row['delivered_at'],
        'items'         => array_map(fn($i) => [
            'id'       => $i['item_id'] !== null ? (int)$i['item_id'] : null,
            'name'     => $i['item_name'],
            'qty'      => (int)$i['quantity'],
            'quantity' => (int)$i['quantity'],
            'price'    => (float)$i['unit_price'],
        ], $itemRows),
    ];
}
function build_order_response(PDO $db, string $orderId): ?array {
    $stmt = $db->prepare("
        SELECT o.*, COALESCE(rst.name, o.restaurant) AS resolved_restaurant_name,
               p.method AS payment_method, p.payment_status,
               d.rider_name, d.delivery_status
        FROM Orders o
        LEFT JOIN Restaurants rst ON rst.restaurant_id = o.restaurant_id
        LEFT JOIN Payments    p   ON p.order_id   = o.order_id
        LEFT JOIN Delivery    d   ON d.order_id   = o.order_id
        WHERE o.order_id = :oid
    ");
    $stmt->execute([':oid' => $orderId]);
    $row = $stmt->fetch();
    if (!$row) return null;
    $items = $db->prepare('SELECT * FROM Order_Items WHERE order_id = :oid');
    $items->execute([':oid' => $orderId]);
    return format_order($row, $items->fetchAll());
}

// ─── Route parsing ──────────────────────────────────────────
$method  = $_SERVER['REQUEST_METHOD'];
$uri     = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/';
// strip optional script-name prefix when not using .htaccess rewrites
$uri     = preg_replace('#^.*/index\.php#', '', $uri);
$uri     = '/' . ltrim($uri, '/');
$segs    = $uri === '/' ? [] : explode('/', trim($uri, '/'));
$q       = $_GET;

// route(): match URL segments to a pattern with :params
function match_route(array $segs, string $pattern, ?array &$params): bool {
    $pSegs = $pattern === '/' ? [] : explode('/', trim($pattern, '/'));
    if (count($pSegs) !== count($segs)) return false;
    $params = [];
    foreach ($pSegs as $i => $p) {
        if (str_starts_with($p, ':')) { $params[substr($p, 1)] = urldecode($segs[$i]); continue; }
        if ($p !== $segs[$i]) return false;
    }
    return true;
}

$db = db();

try {
// ══════════════════════════════════════════════════════════
//  HEALTH
// ══════════════════════════════════════════════════════════
if ($method === 'GET' && match_route($segs, '/api/health', $p)) {
    $db->query('SELECT 1');
    json_out(['ok' => true, 'db' => 'connected', 'database' => DB_NAME]);
}

// ══════════════════════════════════════════════════════════
//  USERS
// ══════════════════════════════════════════════════════════
if ($method === 'POST' && match_route($segs, '/api/users/register', $p)) {
    $b = body();
    if (empty($b['name']) || empty($b['email']) || empty($b['password']))
        err('name, email and password are required', 400);

    $role  = in_array($b['role'] ?? '', ['customer', 'owner'], true) ? $b['role'] : 'customer';
    $email = strtolower($b['email']);

    $dup = $db->prepare('SELECT user_id FROM Users WHERE email = :e');
    $dup->execute([':e' => $email]);
    if ($dup->fetch())
        err('An account with this email already exists. Please log in instead.', 409);

    $hash = password_hash($b['password'], PASSWORD_BCRYPT);
    $ins  = $db->prepare("
        INSERT INTO Users (name, email, phone, address, password, role)
        VALUES (:name, :email, :phone, :address, :password, :role)
    ");
    $ins->execute([
        ':name' => $b['name'], ':email' => $email,
        ':phone' => $b['phone'] ?? '', ':address' => $b['address'] ?? '',
        ':password' => $hash, ':role' => $role,
    ]);
    $id = (int)$db->lastInsertId();
    $u  = $db->prepare('SELECT user_id, name, email, phone, address, role FROM Users WHERE user_id = :id');
    $u->execute([':id' => $id]);
    $row = $u->fetch();
    json_out(['ok' => true, 'user' => [
        'id' => (int)$row['user_id'], 'name' => $row['name'], 'email' => $row['email'],
        'phone' => $row['phone'], 'address' => $row['address'], 'role' => $row['role'],
    ]], 201);
}

if ($method === 'POST' && match_route($segs, '/api/users/login', $p)) {
    $b = body();
    if (empty($b['email']) || empty($b['password'])) err('email and password are required', 400);
    $stmt = $db->prepare('SELECT user_id, name, email, phone, address, role, password FROM Users WHERE email = :e');
    $stmt->execute([':e' => strtolower($b['email'])]);
    $u = $stmt->fetch();
    if (!$u || !password_verify($b['password'], $u['password']))
        err('Invalid email or password', 401);
    json_out(['ok' => true, 'user' => [
        'id' => (int)$u['user_id'], 'name' => $u['name'], 'email' => $u['email'],
        'phone' => $u['phone'], 'address' => $u['address'], 'role' => $u['role'],
    ]]);
}

if ($method === 'GET' && (match_route($segs, '/api/users', $p) || match_route($segs, '/api/admin/users', $p))) {
    require_admin();
    $rows = $db->query('SELECT user_id, name, email, phone, address, role, created_at FROM Users ORDER BY created_at DESC')->fetchAll();
    json_out($rows);
}

if ($method === 'PATCH' && match_route($segs, '/api/users/:email', $p)) {
    $b = body();
    $parts = []; $args = [':email' => strtolower($p['email'])];
    foreach (['name','phone','address'] as $f) {
        if (array_key_exists($f, $b)) { $parts[] = "$f = :$f"; $args[":$f"] = $b[$f]; }
    }
    if (array_key_exists('password', $b)) { $parts[] = 'password = :password'; $args[':password'] = password_hash($b['password'], PASSWORD_BCRYPT); }
    if (!$parts) err('Nothing to update', 400);
    $upd = $db->prepare('UPDATE Users SET ' . implode(', ', $parts) . ' WHERE email = :email');
    $upd->execute($args);
    if ($upd->rowCount() === 0) err('User not found', 404);
    $u = $db->prepare('SELECT user_id, name, email, phone, address, role FROM Users WHERE email = :e');
    $u->execute([':e' => strtolower($p['email'])]);
    $row = $u->fetch();
    json_out(['ok' => true, 'user' => [
        'id' => (int)$row['user_id'], 'name' => $row['name'], 'email' => $row['email'],
        'phone' => $row['phone'], 'address' => $row['address'], 'role' => $row['role'],
    ]]);
}

if ($method === 'DELETE' && (match_route($segs, '/api/users/:email', $p) || match_route($segs, '/api/admin/users/:email', $p))) {
    require_admin();
    $del = $db->prepare('DELETE FROM Users WHERE email = :e');
    $del->execute([':e' => strtolower($p['email'])]);
    json_out(['ok' => true]);
}

// ══════════════════════════════════════════════════════════
//  RESTAURANTS
// ══════════════════════════════════════════════════════════
if ($method === 'GET' && match_route($segs, '/api/restaurants', $p)) {
    json_out($db->query('SELECT * FROM Restaurants ORDER BY name')->fetchAll());
}

if ($method === 'POST' && match_route($segs, '/api/restaurants', $p)) {
    $b = body();
    if (empty($b['name']) || empty($b['location'])) err('name and location are required', 400);
    $ownerId = null;
    if (!empty($b['ownerEmail'])) {
        $s = $db->prepare("SELECT user_id FROM Users WHERE email = :e AND role = 'owner'");
        $s->execute([':e' => strtolower($b['ownerEmail'])]);
        if ($r = $s->fetch()) $ownerId = (int)$r['user_id'];
    }
    $ins = $db->prepare("
        INSERT INTO Restaurants (owner_id, name, cuisine, category, location, contact, status)
        VALUES (:owner_id, :name, :cuisine, :category, :location, :contact, 'pending')
    ");
    $ins->execute([
        ':owner_id' => $ownerId, ':name' => $b['name'],
        ':cuisine'  => $b['cuisine']  ?? '', ':category' => $b['category'] ?? '',
        ':location' => $b['location'], ':contact'  => $b['contact'] ?? '',
    ]);
    $id = (int)$db->lastInsertId();
    $row = $db->query("SELECT * FROM Restaurants WHERE restaurant_id = $id")->fetch();
    json_out(['ok' => true, 'restaurant' => $row], 201);
}

if ($method === 'PATCH' && match_route($segs, '/api/restaurants/:id/status', $p)) {
    $b = body();
    $valid = ['active','inactive','pending'];
    if (empty($b['status']) || !in_array($b['status'], $valid, true))
        err('status must be active, inactive, or pending', 400);
    $u = $db->prepare('UPDATE Restaurants SET status = :s WHERE restaurant_id = :id');
    $u->execute([':s' => $b['status'], ':id' => (int)$p['id']]);
    json_out(['ok' => true]);
}

// ══════════════════════════════════════════════════════════
//  MENU ITEMS
// ══════════════════════════════════════════════════════════
if ($method === 'GET' && match_route($segs, '/api/menu-items', $p)) {
    $where = []; $args = [];
    if (!empty($q['restaurantId'])) { $where[] = 'restaurant_id = :rid'; $args[':rid'] = (int)$q['restaurantId']; }
    if (!empty($q['category']))     { $where[] = 'category = :cat';      $args[':cat'] = $q['category']; }
    if (($q['available'] ?? '') === 'true') $where[] = 'availability = 1';
    $sql = 'SELECT * FROM Menu_Items' . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY category, name';
    $s = $db->prepare($sql); $s->execute($args);
    json_out($s->fetchAll());
}

if ($method === 'POST' && match_route($segs, '/api/menu-items', $p)) {
    $b = body();
    if (empty($b['restaurantId']) || empty($b['name']) || !isset($b['price']))
        err('restaurantId, name and price are required', 400);
    if ((float)$b['price'] < 0) err('price cannot be negative', 400);
    $ins = $db->prepare('
        INSERT INTO Menu_Items (restaurant_id, name, description, price, category, image_url, availability)
        VALUES (:rid, :name, :description, :price, :category, :image_url, :avail)
    ');
    $ins->execute([
        ':rid' => (int)$b['restaurantId'], ':name' => $b['name'],
        ':description' => $b['description'] ?? '', ':price' => (float)$b['price'],
        ':category'    => $b['category']    ?? '', ':image_url' => $b['imageUrl'] ?? '',
        ':avail'       => (($b['availability'] ?? true) !== false) ? 1 : 0,
    ]);
    $id = (int)$db->lastInsertId();
    $row = $db->query("SELECT * FROM Menu_Items WHERE item_id = $id")->fetch();
    json_out(['ok' => true, 'item' => $row], 201);
}

if ($method === 'PATCH' && match_route($segs, '/api/menu-items/:id', $p)) {
    $b = body();
    $map = ['name'=>'name','description'=>'description','price'=>'price','category'=>'category','imageUrl'=>'image_url','availability'=>'availability'];
    $parts = []; $args = [':id' => (int)$p['id']];
    foreach ($map as $k => $col) {
        if (array_key_exists($k, $b)) {
            $parts[] = "$col = :$col";
            $v = $b[$k];
            if ($k === 'price') $v = (float)$v;
            if ($k === 'availability') $v = $v ? 1 : 0;
            $args[":$col"] = $v;
        }
    }
    if (!$parts) err('Nothing to update', 400);
    $u = $db->prepare('UPDATE Menu_Items SET ' . implode(', ', $parts) . ' WHERE item_id = :id');
    $u->execute($args);
    if ($u->rowCount() === 0) err('Menu item not found', 404);
    $row = $db->query('SELECT * FROM Menu_Items WHERE item_id = ' . (int)$p['id'])->fetch();
    json_out(['ok' => true, 'item' => $row]);
}

if ($method === 'DELETE' && match_route($segs, '/api/menu-items/:id', $p)) {
    $d = $db->prepare('DELETE FROM Menu_Items WHERE item_id = :id');
    $d->execute([':id' => (int)$p['id']]);
    if ($d->rowCount() === 0) err('Menu item not found', 404);
    json_out(['ok' => true]);
}

// ══════════════════════════════════════════════════════════
//  ORDERS
// ══════════════════════════════════════════════════════════
if ($method === 'POST' && match_route($segs, '/api/orders', $p)) {
    $b = body();
    if (empty($b['orderId'])) err('orderId is required', 400);

    $exists = $db->prepare('SELECT order_id FROM Orders WHERE order_id = :oid');
    $exists->execute([':oid' => $b['orderId']]);
    if ($exists->fetch()) json_out(['ok' => true, 'order' => build_order_response($db, $b['orderId'])]);

    $userId = $b['userId'] ?? null;
    if (!$userId && !empty($b['customerEmail'])) {
        $u = $db->prepare('SELECT user_id FROM Users WHERE email = :e');
        $u->execute([':e' => strtolower($b['customerEmail'])]);
        if ($r = $u->fetch()) $userId = (int)$r['user_id'];
    }

    $db->beginTransaction();
    try {
        $ins = $db->prepare('
            INSERT INTO Orders
              (order_id, user_id, customer_email, customer_name, restaurant, restaurant_id,
               address, subtotal, delivery_fee, total, status, status_step, delivery_type, rider,
               order_date, placed_at)
            VALUES
              (:order_id, :user_id, :customer_email, :customer_name, :restaurant, :restaurant_id,
               :address, :subtotal, :delivery_fee, :total, :status, :status_step, :delivery_type, :rider,
               :order_date, :placed_at)
        ');
        $ins->execute([
            ':order_id'       => $b['orderId'],
            ':user_id'        => $userId,
            ':customer_email' => strtolower($b['customerEmail'] ?? ''),
            ':customer_name'  => $b['customerName'] ?? '',
            ':restaurant'     => $b['restaurant']   ?? '',
            ':restaurant_id'  => $b['restaurantId'] ?? null,
            ':address'        => $b['address']      ?? '',
            ':subtotal'       => $b['subtotal']     ?? 0,
            ':delivery_fee'   => $b['deliveryFee']  ?? 0,
            ':total'          => $b['total']        ?? 0,
            ':status'         => $b['status']       ?? 'pending',
            ':status_step'    => $b['statusStep']   ?? 1,
            ':delivery_type'  => $b['deliveryType'] ?? 'Delivery',
            ':rider'          => $b['rider']        ?? 'Marcus R.',
            ':order_date'     => $b['date']     ? substr($b['date'], 0, 10) : date('Y-m-d'),
            ':placed_at'      => $b['placedAt'] ? date('Y-m-d H:i:s', strtotime($b['placedAt'])) : date('Y-m-d H:i:s'),
        ]);

        $itemStmt = $db->prepare('
            INSERT INTO Order_Items (order_id, item_id, item_name, quantity, unit_price)
            VALUES (:oid, :item_id, :item_name, :qty, :price)
        ');
        foreach (($b['items'] ?? []) as $it) {
            $itemStmt->execute([
                ':oid'       => $b['orderId'],
                ':item_id'   => $it['id'] ?? null,
                ':item_name' => $it['name'] ?? '',
                ':qty'       => $it['qty'] ?? ($it['quantity'] ?? 1),
                ':price'     => $it['price'] ?? 0,
            ]);
        }

        $db->prepare('
            INSERT INTO Payments (order_id, method, payment_meta, payment_status)
            VALUES (:oid, :method, :meta, :pstatus)
        ')->execute([
            ':oid'    => $b['orderId'],
            ':method' => $b['payment']     ?? 'cash',
            ':meta'   => $b['paymentMeta'] ?? '',
            ':pstatus'=> 'paid',
        ]);

        $db->prepare('
            INSERT INTO Delivery (order_id, rider_name, delivery_status)
            VALUES (:oid, :rider, :ds)
        ')->execute([
            ':oid'   => $b['orderId'],
            ':rider' => $b['rider'] ?? 'Marcus R.',
            ':ds'    => 'pending',
        ]);

        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
    json_out(['ok' => true, 'order' => build_order_response($db, $b['orderId'])], 201);
}

if ($method === 'GET' && match_route($segs, '/api/orders', $p)) {
    $where = []; $args = [];
    if (!empty($q['restaurantId']))  { $where[] = 'o.restaurant_id = :rid';    $args[':rid']    = (int)$q['restaurantId']; }
    if (!empty($q['customerEmail'])) { $where[] = 'o.customer_email = :cemail'; $args[':cemail'] = strtolower($q['customerEmail']); }
    if (!empty($q['userId']))        { $where[] = 'o.user_id = :uid';           $args[':uid']    = (int)$q['userId']; }
    if (!empty($q['status']))        { $where[] = 'o.status = :status';         $args[':status'] = $q['status']; }
    $sql = '
        SELECT o.*, COALESCE(rst.name, o.restaurant) AS resolved_restaurant_name,
               p.method AS payment_method, p.payment_status,
               d.rider_name, d.delivery_status
        FROM Orders o
        LEFT JOIN Restaurants rst ON rst.restaurant_id = o.restaurant_id
        LEFT JOIN Payments    p   ON p.order_id   = o.order_id
        LEFT JOIN Delivery    d   ON d.order_id   = o.order_id
    ' . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY o.placed_at DESC';
    $s = $db->prepare($sql); $s->execute($args);
    $rows = $s->fetchAll();

    $itemMap = [];
    if ($rows) {
        $ids   = array_column($rows, 'order_id');
        $place = implode(',', array_fill(0, count($ids), '?'));
        $is    = $db->prepare("SELECT * FROM Order_Items WHERE order_id IN ($place)");
        $is->execute($ids);
        foreach ($is->fetchAll() as $it) $itemMap[$it['order_id']][] = $it;
    }
    json_out(array_map(fn($r) => format_order($r, $itemMap[$r['order_id']] ?? []), $rows));
}

if ($method === 'PATCH' && match_route($segs, '/api/orders/:orderId/status', $p)) {
    $b = body();
    $valid = ['pending','accepted','preparing','out for delivery','ready for pickup','delivered','cancelled'];
    if (empty($b['status'])) err('status is required', 400);
    if (!in_array($b['status'], $valid, true)) err('status must be one of: ' . implode(', ', $valid), 400);

    $db->beginTransaction();
    try {
        $set = ['status = :status']; $args = [':status' => $b['status'], ':oid' => $p['orderId']];
        if (isset($b['statusStep']) && is_numeric($b['statusStep'])) { $set[] = 'status_step = :step'; $args[':step'] = (int)$b['statusStep']; }
        if ($b['status'] === 'delivered') $set[] = 'delivered_at = NOW()';
        if (!empty($b['deliveryType']))   { $set[] = 'delivery_type = :dtype'; $args[':dtype'] = $b['deliveryType']; }

        $u = $db->prepare('UPDATE Orders SET ' . implode(', ', $set) . ' WHERE order_id = :oid');
        $u->execute($args);
        if ($u->rowCount() === 0) {
            $db->rollBack();
            err('Order not found', 404);
        }
        $dsMap = [
            'accepted'         => 'assigned',
            'preparing'        => 'preparing',
            'out for delivery' => 'out for delivery',
            'delivered'        => 'delivered',
            'cancelled'        => 'cancelled',
        ];
        $ds = $dsMap[$b['status']] ?? 'pending';
        $db->prepare('UPDATE Delivery SET delivery_status = :ds WHERE order_id = :oid')
           ->execute([':ds' => $ds, ':oid' => $p['orderId']]);
        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
    json_out(['ok' => true, 'order' => build_order_response($db, $p['orderId'])]);
}

// ══════════════════════════════════════════════════════════
//  REVIEWS
// ══════════════════════════════════════════════════════════
if ($method === 'POST' && match_route($segs, '/api/reviews', $p)) {
    $b = body();
    if (empty($b['rating'])) err('rating is required', 400);
    $userId = null;
    if (!empty($b['customerEmail'])) {
        $u = $db->prepare('SELECT user_id FROM Users WHERE email = :e');
        $u->execute([':e' => strtolower($b['customerEmail'])]);
        if ($r = $u->fetch()) $userId = (int)$r['user_id'];
    }
    $db->beginTransaction();
    try {
        $db->prepare('
            INSERT INTO Reviews (order_id, user_id, restaurant_id, customer_email, restaurant, rating, comment)
            VALUES (:oid, :uid, :rid, :ce, :rest, :rating, :comment)
        ')->execute([
            ':oid'   => $b['orderId']      ?? null,
            ':uid'   => $userId,
            ':rid'   => $b['restaurantId'] ?? null,
            ':ce'    => strtolower($b['customerEmail'] ?? ''),
            ':rest'  => $b['restaurant']   ?? '',
            ':rating'=> (int)$b['rating'],
            ':comment'=> $b['comment']     ?? '',
        ]);
        if (!empty($b['orderId'])) {
            $db->prepare('UPDATE Orders SET reviewed = 1 WHERE order_id = :oid')
               ->execute([':oid' => $b['orderId']]);
        }
        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
    json_out(['ok' => true], 201);
}

if ($method === 'GET' && match_route($segs, '/api/reviews', $p)) {
    $where = []; $args = [];
    if (!empty($q['restaurant']))   { $where[] = 'restaurant = :r';     $args[':r']   = $q['restaurant']; }
    if (!empty($q['restaurantId'])) { $where[] = 'restaurant_id = :rid';$args[':rid'] = (int)$q['restaurantId']; }
    $sql = 'SELECT * FROM Reviews' . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY created_at DESC';
    $s = $db->prepare($sql); $s->execute($args);
    json_out($s->fetchAll());
}

// ══════════════════════════════════════════════════════════
//  RIDERS
// ══════════════════════════════════════════════════════════
if ($method === 'GET' && match_route($segs, '/api/riders', $p)) {
    json_out($db->query('SELECT * FROM Riders ORDER BY name')->fetchAll());
}
if ($method === 'POST' && match_route($segs, '/api/riders', $p)) {
    $b = body();
    if (empty($b['name'])) err('name is required', 400);
    $ins = $db->prepare('
        INSERT INTO Riders (name, phone, vehicle, zone, rating, is_available)
        VALUES (:name, :phone, :vehicle, :zone, :rating, 1)
    ');
    $ins->execute([
        ':name'    => $b['name'],
        ':phone'   => $b['phone']   ?? '',
        ':vehicle' => $b['vehicle'] ?? 'Bike',
        ':zone'    => $b['zone']    ?? 'General',
        ':rating'  => (float)($b['rating'] ?? 5.0),
    ]);
    $id  = (int)$db->lastInsertId();
    $row = $db->query("SELECT * FROM Riders WHERE rider_id = $id")->fetch();
    json_out(['ok' => true, 'rider' => $row], 201);
}
if ($method === 'PATCH' && match_route($segs, '/api/riders/:id/toggle', $p)) {
    $u = $db->prepare('UPDATE Riders SET is_available = CASE WHEN is_available = 1 THEN 0 ELSE 1 END WHERE rider_id = :id');
    $u->execute([':id' => (int)$p['id']]);
    if ($u->rowCount() === 0) err('Rider not found', 404);
    $row = $db->query('SELECT * FROM Riders WHERE rider_id = ' . (int)$p['id'])->fetch();
    json_out(['ok' => true, 'rider' => $row]);
}
if ($method === 'DELETE' && match_route($segs, '/api/riders/:id', $p)) {
    $d = $db->prepare('DELETE FROM Riders WHERE rider_id = :id');
    $d->execute([':id' => (int)$p['id']]);
    json_out(['ok' => true]);
}

// ══════════════════════════════════════════════════════════
//  REPORTS
// ══════════════════════════════════════════════════════════
if ($method === 'GET' && match_route($segs, '/api/reports/sales', $p)) {
    if (empty($q['restaurantId'])) err('restaurantId is required', 400);
    $rid = (int)$q['restaurantId'];

    $summary = $db->prepare("
        SELECT COUNT(*) AS total_orders,
               SUM(CASE WHEN status='delivered' THEN 1 ELSE 0 END) AS delivered_orders,
               SUM(CASE WHEN status='cancelled' THEN 1 ELSE 0 END) AS cancelled_orders,
               IFNULL(SUM(CASE WHEN status='delivered' THEN total ELSE 0 END), 0) AS total_revenue,
               IFNULL(AVG(CASE WHEN status='delivered' THEN total END), 0)        AS avg_order_value
        FROM Orders WHERE restaurant_id = :rid
    ");
    $summary->execute([':rid' => $rid]);

    $daily = $db->prepare("
        SELECT order_date, COUNT(*) AS orders_count, SUM(total) AS revenue
        FROM Orders
        WHERE restaurant_id = :rid AND status='delivered'
          AND order_date >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
        GROUP BY order_date ORDER BY order_date DESC
    ");
    $daily->execute([':rid' => $rid]);

    $topItems = $db->prepare("
        SELECT oi.item_name,
               SUM(oi.quantity)                       AS total_sold,
               SUM(oi.quantity * oi.unit_price)       AS total_revenue
        FROM Order_Items oi
        JOIN Orders o ON o.order_id = oi.order_id
        WHERE o.restaurant_id = :rid AND o.status='delivered'
        GROUP BY oi.item_name ORDER BY total_sold DESC LIMIT 10
    ");
    $topItems->execute([':rid' => $rid]);

    $rating = $db->prepare("
        SELECT COUNT(*) AS total_reviews,
               IFNULL(AVG(rating), 0) AS avg_rating
        FROM Reviews WHERE restaurant_id = :rid
    ");
    $rating->execute([':rid' => $rid]);

    json_out([
        'summary'  => $summary->fetch(),
        'daily'    => $daily->fetchAll(),
        'topItems' => $topItems->fetchAll(),
        'rating'   => $rating->fetch(),
    ]);
}

if ($method === 'GET' && match_route($segs, '/api/reports/summary', $p)) {
    require_admin();
    $overview = $db->query("
        SELECT
          (SELECT COUNT(*) FROM Users WHERE role='customer') AS total_customers,
          (SELECT COUNT(*) FROM Users WHERE role='owner')    AS total_owners,
          (SELECT COUNT(*) FROM Restaurants WHERE status='active') AS active_restaurants,
          (SELECT COUNT(*) FROM Orders) AS total_orders,
          (SELECT IFNULL(SUM(total),0) FROM Orders WHERE status='delivered') AS total_revenue,
          (SELECT COUNT(*) FROM Orders WHERE status='pending') AS pending_orders,
          (SELECT COUNT(*) FROM Reviews) AS total_reviews
    ")->fetch();
    $topRestaurants = $db->query("
        SELECT r.name, COUNT(o.order_id) AS total_orders, SUM(o.total) AS revenue
        FROM Restaurants r
        JOIN Orders o ON o.restaurant_id = r.restaurant_id
        WHERE o.status='delivered'
        GROUP BY r.restaurant_id, r.name
        ORDER BY revenue DESC LIMIT 5
    ")->fetchAll();
    $recentOrders = $db->query("
        SELECT order_id, customer_name, restaurant, total, status, placed_at
        FROM Orders ORDER BY placed_at DESC LIMIT 10
    ")->fetchAll();
    json_out(['overview' => $overview, 'topRestaurants' => $topRestaurants, 'recentOrders' => $recentOrders]);
}

// ─── Fallthrough ─────────────────────────────────────────────
err('Not found: ' . $method . ' ' . $uri, 404);

} catch (Throwable $e) {
    if ($db->inTransaction()) $db->rollBack();
    err($e->getMessage(), 500);
}
