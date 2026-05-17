# Savoria — PHP / MySQL Backend (XAMPP)

Drop-in replacement for the Node + SQL Server backend. **Zero frontend changes**: the front-end already defaults to `http://localhost:5000` (`window.SAVORIA_API_URL` in `app.js`), so we just make Apache listen on port **5000** with this folder as the document root.

---

## Files in this package

| File            | Purpose                                                                          |
|-----------------|----------------------------------------------------------------------------------|
| `db.php`        | PDO MySQL connection (drop-in for `mysqli`). Reads env vars or uses XAMPP defaults. |
| `index.php`     | Single front controller — implements every `/api/...` endpoint from `server.js`. |
| `.htaccess`     | Rewrites `/api/...` → `index.php`.                                               |
| `database.sql`  | Full MySQL schema (9 tables, FKs, indexes, CHECK constraints).                   |
| `README.md`     | This file.                                                                       |

---

## 1) Install XAMPP

Download and install **XAMPP** (PHP 8.1+ recommended) from <https://www.apachefriends.org>. Start **Apache** and **MySQL** from the XAMPP Control Panel.

## 2) Create the database

1. Open <http://localhost/phpmyadmin>.
2. Click **Import** → choose `database.sql` → **Go**. This creates `savoria_db` with all 9 tables.

CLI alternative:
```bash
mysql -u root < database.sql
```

## 3) Drop the backend folder into XAMPP

Copy the entire `savoria-php-backend/` folder into `C:\xampp\htdocs\` (Windows) or `/Applications/XAMPP/htdocs/` (macOS).

## 4) Make Apache listen on port 5000 (so the frontend works unchanged)

The frontend hardcodes `http://localhost:5000` as the default API URL. Configure Apache to serve this folder on port 5000:

Edit `C:\xampp\apache\conf\httpd.conf` and add at the bottom:

```apache
Listen 5000

<VirtualHost *:5000>
    DocumentRoot "C:/xampp/htdocs/savoria-php-backend"
    <Directory "C:/xampp/htdocs/savoria-php-backend">
        AllowOverride All
        Require all granted
    </Directory>
</VirtualHost>
```

Restart Apache from the XAMPP Control Panel.

Verify: <http://localhost:5000/api/health> should return:
```json
{"ok":true,"db":"connected","database":"savoria_db"}
```

## 5) Serve the frontend

Put your existing frontend files (`index.html`, `owner-portal.html`, `app.js`, `style.css`, `data.js`, `admin-config.js`) in **any** XAMPP folder, e.g. `C:\xampp\htdocs\savoria\`, and open <http://localhost/savoria/>. CORS is already configured to allow any `localhost`/`127.0.0.1` origin, so the frontend talks to `http://localhost:5000` without changes.

## 6) (Optional) Admin token

Admin-only routes (`GET /api/admin/users`, `DELETE /api/admin/users/:email`, `GET /api/reports/summary`) require an `X-Admin-Token` header. Set the expected value via env var. In XAMPP, edit `C:\xampp\apache\conf\extra\httpd-vhosts.conf` (or the `<VirtualHost *:5000>` block above) and add:

```apache
SetEnv ADMIN_API_TOKEN your-long-random-string
SetEnv ALLOWED_ORIGIN http://localhost
```

Restart Apache.

---

## DB credentials

Defaults match a stock XAMPP install:
- host `127.0.0.1`, port `3306`, user `root`, password `(empty)`, database `savoria_db`

Override via env vars (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`) using `SetEnv` in the VirtualHost, or edit the constants at the top of `db.php`.

---

## Frontend → Backend endpoint map

Every route the frontend (`app.js`'s `SavoriaAPI`) hits is implemented byte-for-byte compatible with the original Node backend.

| Frontend call                          | Method  | Endpoint                                 | Notes                              |
|----------------------------------------|---------|------------------------------------------|------------------------------------|
| `SavoriaAPI.health()`                  | GET     | `/api/health`                            | DB check                            |
| `SavoriaAPI.register(body)`            | POST    | `/api/users/register`                    | bcrypt hash via `password_hash()`   |
| `SavoriaAPI.login(body)`               | POST    | `/api/users/login`                       | `password_verify()`                 |
| `SavoriaAPI.listUsers()`               | GET     | `/api/users` *(alias `/api/admin/users`)* | Requires `X-Admin-Token`            |
| `SavoriaAPI.updateUser(email, body)`   | PATCH   | `/api/users/:email`                      |                                     |
| `SavoriaAPI.deleteUser(email)`         | DELETE  | `/api/users/:email`                      | Requires `X-Admin-Token`            |
| `SavoriaAPI.createOrder(body)`         | POST    | `/api/orders`                            | Transactional, idempotent on `orderId` |
| `SavoriaAPI.listOrders(q)`             | GET     | `/api/orders?restaurantId=&customerEmail=&userId=&status=` |   |
| `SavoriaAPI.updateOrderStatus(id,b)`   | PATCH   | `/api/orders/:orderId/status`            | Validates against status enum       |
| `SavoriaAPI.submitReviewDB(body)`      | POST    | `/api/reviews`                           | Sets `orders.reviewed=1` if linked  |
| `SavoriaAPI.getReviews(restaurant)`    | GET     | `/api/reviews?restaurant=` (or `restaurantId=`) |                              |
| `SavoriaAPI.getRestaurants()`          | GET     | `/api/restaurants`                       |                                     |
| `SavoriaAPI.createRestaurant(body)`    | POST    | `/api/restaurants`                       | Status starts `pending`             |
| `SavoriaAPI.updateRestaurantStatus`    | PATCH   | `/api/restaurants/:id/status`            |                                     |
| `SavoriaAPI.getMenuItems(restaurantId)`| GET     | `/api/menu-items?restaurantId=`          |                                     |
| `SavoriaAPI.createMenuItem(body)`      | POST    | `/api/menu-items`                        |                                     |
| `SavoriaAPI.updateMenuItem(id, body)`  | PATCH   | `/api/menu-items/:id`                    |                                     |
| `SavoriaAPI.deleteMenuItem(id)`        | DELETE  | `/api/menu-items/:id`                    |                                     |
| `SavoriaAPI.getRiders()`               | GET     | `/api/riders`                            |                                     |
| `SavoriaAPI.createRider(body)`         | POST    | `/api/riders`                            |                                     |
| `SavoriaAPI.toggleRider(id)`           | PATCH   | `/api/riders/:id/toggle`                 |                                     |
| `SavoriaAPI.deleteRider(id)`           | DELETE  | `/api/riders/:id`                        |                                     |
| Reports                                | GET     | `/api/reports/sales?restaurantId=`       |                                     |
| Reports                                | GET     | `/api/reports/summary`                   | Requires `X-Admin-Token`            |

---

## Switch from PDO to mysqli?

`db.php` uses **PDO** (recommended — prepared statements + transactions + cleaner API). If you must use `mysqli`, swap `db.php` for:

```php
<?php
function db(): mysqli {
    static $c = null;
    if ($c) return $c;
    $c = new mysqli('127.0.0.1', 'root', '', 'savoria_db', 3306);
    if ($c->connect_error) { http_response_code(503); echo json_encode(['error'=>$c->connect_error]); exit; }
    $c->set_charset('utf8mb4');
    return $c;
}
```
…and rewrite the prepared-statement helpers in `index.php` accordingly. PDO is strongly preferred and the codebase ships with it.

---

## Troubleshooting

- **`http://localhost:5000` doesn't load** → the `Listen 5000` directive wasn't added or Apache wasn't restarted. Check the XAMPP Apache error log.
- **`{"error":"SQLSTATE[HY000] [1049] Unknown database 'savoria_db'"}`** → import `database.sql` via phpMyAdmin first.
- **`{"error":"Admin API not configured..."}`** → you hit an admin route without setting `ADMIN_API_TOKEN`. See step 6.
- **CORS error in browser** → make sure your frontend is on a `localhost` or `127.0.0.1` URL. Any other origin must be added to `ALLOWED_ORIGIN`.
