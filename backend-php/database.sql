-- ============================================================
--  Savoria — MySQL Schema (XAMPP / MariaDB / MySQL 5.7+)
--
--  Run ONCE in phpMyAdmin:
--    1. http://localhost/phpmyadmin
--    2. Click "Import"  →  choose this file  →  Go
--
--  Or from the CLI:
--    mysql -u root < database.sql
-- ============================================================

DROP DATABASE IF EXISTS savoria_db;
CREATE DATABASE savoria_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE savoria_db;

-- ------------------------------------------------------------
--  1. Users
-- ------------------------------------------------------------
CREATE TABLE Users (
    user_id    INT           AUTO_INCREMENT PRIMARY KEY,
    name       VARCHAR(100)  NOT NULL,
    email      VARCHAR(150)  NOT NULL UNIQUE,
    phone      VARCHAR(30)   NOT NULL DEFAULT '',
    address    VARCHAR(300)  NOT NULL DEFAULT '',
    password   VARCHAR(255)  NOT NULL,
    role       VARCHAR(20)   NOT NULL DEFAULT 'customer',
    is_deleted TINYINT(1)    NOT NULL DEFAULT 0,
    created_at TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX IX_Users_Email (email),
    INDEX IX_Users_Phone (phone),
    INDEX IX_Users_Role  (role),
    CONSTRAINT CK_Users_Role CHECK (role IN ('customer','owner','admin'))
) ENGINE=InnoDB;

-- ------------------------------------------------------------
--  2. Restaurants
-- ------------------------------------------------------------
CREATE TABLE Restaurants (
    restaurant_id INT           AUTO_INCREMENT PRIMARY KEY,
    owner_id      INT           NULL,
    name          VARCHAR(150)  NOT NULL,
    cuisine       VARCHAR(100)  NOT NULL DEFAULT '',
    category      VARCHAR(100)  NOT NULL DEFAULT '',
    location      VARCHAR(200)  NOT NULL DEFAULT '',
    contact       VARCHAR(100)  NOT NULL DEFAULT '',
    status        VARCHAR(20)   NOT NULL DEFAULT 'pending',
    rating        DECIMAL(3,2)  NOT NULL DEFAULT 0.00,
    is_deleted    TINYINT(1)    NOT NULL DEFAULT 0,
    created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX IX_Restaurants_OwnerId (owner_id),
    INDEX IX_Restaurants_Status  (status),
    CONSTRAINT FK_Restaurants_Owner FOREIGN KEY (owner_id)
        REFERENCES Users(user_id) ON DELETE SET NULL,
    CONSTRAINT CK_Restaurants_Status CHECK (status IN ('active','inactive','pending')),
    CONSTRAINT CK_Restaurants_Rating CHECK (rating BETWEEN 0 AND 5)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
--  3. Menu_Items
-- ------------------------------------------------------------
CREATE TABLE Menu_Items (
    item_id       INT           AUTO_INCREMENT PRIMARY KEY,
    restaurant_id INT           NOT NULL,
    name          VARCHAR(200)  NOT NULL,
    description   VARCHAR(500)  NOT NULL DEFAULT '',
    price         DECIMAL(10,2) NOT NULL,
    category      VARCHAR(100)  NOT NULL DEFAULT '',
    image_url     VARCHAR(500)  NOT NULL DEFAULT '',
    availability  TINYINT(1)    NOT NULL DEFAULT 1,
    is_deleted    TINYINT(1)    NOT NULL DEFAULT 0,
    created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX IX_MenuItems_RestaurantId (restaurant_id),
    INDEX IX_MenuItems_Category     (category),
    CONSTRAINT FK_MenuItems_Restaurant FOREIGN KEY (restaurant_id)
        REFERENCES Restaurants(restaurant_id) ON DELETE CASCADE,
    CONSTRAINT CK_MenuItems_Price CHECK (price >= 0)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
--  4. Orders
-- ------------------------------------------------------------
CREATE TABLE Orders (
    order_id       VARCHAR(50)  NOT NULL PRIMARY KEY,
    user_id        INT          NULL,
    customer_email VARCHAR(150) NOT NULL DEFAULT '',
    customer_name  VARCHAR(100) NOT NULL DEFAULT '',
    restaurant     VARCHAR(150) NOT NULL DEFAULT '',
    restaurant_id  INT          NULL,
    address        VARCHAR(300) NOT NULL DEFAULT '',
    subtotal       DECIMAL(10,2) NOT NULL DEFAULT 0,
    delivery_fee   DECIMAL(10,2) NOT NULL DEFAULT 0,
    total          DECIMAL(10,2) NOT NULL DEFAULT 0,
    status         VARCHAR(30)   NOT NULL DEFAULT 'pending',
    status_step    INT           NOT NULL DEFAULT 1,
    delivery_type  VARCHAR(20)   NOT NULL DEFAULT 'Delivery',
    rider          VARCHAR(100)  NOT NULL DEFAULT 'Marcus R.',
    reviewed       TINYINT(1)    NOT NULL DEFAULT 0,
    order_date     DATE          NOT NULL,
    placed_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    delivered_at   DATETIME      NULL,
    INDEX IX_Orders_UserId        (user_id),
    INDEX IX_Orders_CustomerEmail (customer_email),
    INDEX IX_Orders_RestaurantId  (restaurant_id),
    INDEX IX_Orders_Status        (status),
    INDEX IX_Orders_OrderDate     (order_date),
    CONSTRAINT FK_Orders_User       FOREIGN KEY (user_id)
        REFERENCES Users(user_id) ON DELETE SET NULL,
    CONSTRAINT FK_Orders_Restaurant FOREIGN KEY (restaurant_id)
        REFERENCES Restaurants(restaurant_id) ON DELETE SET NULL,
    CONSTRAINT CK_Orders_Status CHECK (
        status IN ('pending','accepted','preparing','out for delivery','ready for pickup','delivered','cancelled')
    ),
    CONSTRAINT CK_Orders_Step  CHECK (status_step BETWEEN 0 AND 5),
    CONSTRAINT CK_Orders_Total CHECK (total >= 0),
    CONSTRAINT CK_Orders_Sub   CHECK (subtotal >= 0)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
--  5. Order_Items
-- ------------------------------------------------------------
CREATE TABLE Order_Items (
    order_item_id INT          AUTO_INCREMENT PRIMARY KEY,
    order_id      VARCHAR(50)  NOT NULL,
    item_id       INT          NULL,
    item_name     VARCHAR(200) NOT NULL DEFAULT '',
    quantity      INT          NOT NULL DEFAULT 1,
    unit_price    DECIMAL(10,2) NOT NULL DEFAULT 0,
    INDEX IX_OrderItems_OrderId (order_id),
    CONSTRAINT FK_OrderItems_Order FOREIGN KEY (order_id)
        REFERENCES Orders(order_id) ON DELETE CASCADE,
    CONSTRAINT CK_OrderItems_Qty   CHECK (quantity > 0),
    CONSTRAINT CK_OrderItems_Price CHECK (unit_price >= 0)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
--  6. Payments
-- ------------------------------------------------------------
CREATE TABLE Payments (
    payment_id     INT          AUTO_INCREMENT PRIMARY KEY,
    order_id       VARCHAR(50)  NOT NULL UNIQUE,
    method         VARCHAR(30)  NOT NULL DEFAULT 'cash',
    payment_meta   VARCHAR(200) NOT NULL DEFAULT '',
    payment_status VARCHAR(20)  NOT NULL DEFAULT 'paid',
    paid_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT FK_Payments_Order  FOREIGN KEY (order_id)
        REFERENCES Orders(order_id) ON DELETE CASCADE,
    CONSTRAINT CK_Payments_Method CHECK (method IN ('cash','card','wallet')),
    CONSTRAINT CK_Payments_Status CHECK (payment_status IN ('paid','pending','refunded','failed'))
) ENGINE=InnoDB;

-- ------------------------------------------------------------
--  7. Delivery
-- ------------------------------------------------------------
CREATE TABLE Delivery (
    delivery_id     INT          AUTO_INCREMENT PRIMARY KEY,
    order_id        VARCHAR(50)  NOT NULL UNIQUE,
    rider_name      VARCHAR(100) NOT NULL DEFAULT '',
    delivery_status VARCHAR(30)  NOT NULL DEFAULT 'pending',
    assigned_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    delivered_at    DATETIME     NULL,
    CONSTRAINT FK_Delivery_Order  FOREIGN KEY (order_id)
        REFERENCES Orders(order_id) ON DELETE CASCADE,
    CONSTRAINT CK_Delivery_Status CHECK (
        delivery_status IN ('pending','assigned','preparing','out for delivery','delivered','cancelled')
    )
) ENGINE=InnoDB;

-- ------------------------------------------------------------
--  8. Reviews
-- ------------------------------------------------------------
CREATE TABLE Reviews (
    review_id      INT          AUTO_INCREMENT PRIMARY KEY,
    order_id       VARCHAR(50)  NULL,
    user_id        INT          NULL,
    restaurant_id  INT          NULL,
    customer_email VARCHAR(150) NOT NULL DEFAULT '',
    restaurant     VARCHAR(150) NOT NULL DEFAULT '',
    rating         INT          NOT NULL,
    comment        TEXT         NOT NULL,
    created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX IX_Reviews_UserId        (user_id),
    INDEX IX_Reviews_RestaurantId  (restaurant_id),
    INDEX IX_Reviews_Restaurant    (restaurant),
    INDEX IX_Reviews_CustomerEmail (customer_email),
    INDEX IX_Reviews_OrderId       (order_id),
    CONSTRAINT FK_Reviews_Order      FOREIGN KEY (order_id)
        REFERENCES Orders(order_id) ON DELETE SET NULL,
    CONSTRAINT FK_Reviews_User       FOREIGN KEY (user_id)
        REFERENCES Users(user_id) ON DELETE SET NULL,
    CONSTRAINT FK_Reviews_Restaurant FOREIGN KEY (restaurant_id)
        REFERENCES Restaurants(restaurant_id) ON DELETE SET NULL,
    CONSTRAINT CK_Reviews_Rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
--  9. Riders
-- ------------------------------------------------------------
CREATE TABLE Riders (
    rider_id     INT          AUTO_INCREMENT PRIMARY KEY,
    name         VARCHAR(100) NOT NULL,
    phone        VARCHAR(30)  NOT NULL DEFAULT '',
    vehicle      VARCHAR(50)  NOT NULL DEFAULT 'Bike',
    zone         VARCHAR(80)  NOT NULL DEFAULT 'General',
    rating       DECIMAL(3,2) NOT NULL DEFAULT 5.00,
    is_available TINYINT(1)   NOT NULL DEFAULT 1,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
