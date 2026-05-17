<?php
// ============================================================
//  db.php — MySQL PDO connection for XAMPP
// ============================================================
// Loaded by index.php (front controller). Returns a PDO instance via db().
//
// Defaults match a stock XAMPP install:
//   host=127.0.0.1  port=3306  user=root  password=''  database=savoria_db
//
// Override any of these with environment variables or by editing the
// constants below.
// ============================================================

const DB_HOST = '127.0.0.1';
const DB_PORT = 3306;
const DB_NAME = 'savoria_db';
const DB_USER = 'root';
const DB_PASS = '';

function db(): PDO {
    static $pdo = null;
    if ($pdo !== null) return $pdo;

    $host = getenv('DB_HOST') ?: DB_HOST;
    $port = getenv('DB_PORT') ?: DB_PORT;
    $name = getenv('DB_NAME') ?: DB_NAME;
    $user = getenv('DB_USER') ?: DB_USER;
    $pass = getenv('DB_PASS');
    if ($pass === false) $pass = DB_PASS;

    $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";
    try {
        $pdo = new PDO($dsn, $user, $pass, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    } catch (Throwable $e) {
        http_response_code(503);
        header('Content-Type: application/json');
        echo json_encode(['ok' => false, 'db' => 'disconnected', 'error' => $e->getMessage()]);
        exit;
    }
    return $pdo;
}
