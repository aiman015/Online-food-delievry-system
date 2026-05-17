# Savoria — Frontend + PHP Backend

This package combines the Savoria frontend with the PHP/MySQL backend.
The Node/SSM backend has been removed.

## Structure

```
savoria-with-php-backend/
├── index.html              ← Customer-facing frontend
├── owner-portal.html       ← Owner/admin portal
├── app.js                  ← Frontend JS (API calls, UI logic)
├── style.css               ← Styles
├── data.js                 ← Static data
├── admin-config.example.js ← Copy to admin-config.js and fill in credentials
├── CHANGELOG-v4.md
└── backend-php/            ← PHP/MySQL backend (XAMPP)
    ├── index.php           ← Single front controller (all /api/... routes)
    ├── db.php              ← PDO MySQL connection
    ├── .htaccess           ← Rewrites /api/... → index.php
    ├── database.sql        ← Full MySQL schema (9 tables)
    └── README.md           ← Full setup instructions
```

## Quick Setup

1. Install **XAMPP** (PHP 8.1+), start Apache + MySQL.
2. Import `backend-php/database.sql` into phpMyAdmin → creates `savoria_db`.
3. Copy `backend-php/` folder to `C:\xampp\htdocs\savoria-php-backend\`.
4. Configure Apache to serve it on **port 5000** (see `backend-php/README.md` step 4).
5. Copy frontend files (`index.html`, `owner-portal.html`, `app.js`, `style.css`, `data.js`) to any XAMPP folder, e.g. `C:\xampp\htdocs\savoria\`.
6. Copy `admin-config.example.js` → `admin-config.js`, fill in your admin credentials, load it before `app.js` in HTML.
7. Open `http://localhost/savoria/` — frontend auto-connects to `http://localhost:5000`.

See `backend-php/README.md` for full instructions, CORS config, and troubleshooting.
