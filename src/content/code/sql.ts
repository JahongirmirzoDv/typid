/**
 * SQL snippets for the code-typing course and practice mode.
 * Every snippet was written for Typid; none is copied from another source.
 */

/**
 * SQL snippets to type, ordered from the fewest symbols to the most.
 * Indented with 2 spaces. See `./index.ts` for the rules every snippet keeps.
 */
export const sqlSnippets: readonly { title: string; code: string }[] = [
  {
    title: "Cheapest in stock",
    code: `SELECT id, name, price
FROM products
WHERE price < 20
  AND stock > 0
ORDER BY price DESC
LIMIT 10;`,
  },
  {
    title: "Select with a filter",
    code: `SELECT name, email
FROM users
WHERE country = 'Canada'
ORDER BY name;`,
  },
  {
    title: "Combine two lists",
    code: `SELECT email, 'customer' AS source
FROM users
UNION
SELECT email, 'subscriber' AS source
FROM newsletter
ORDER BY email;`,
  },
  {
    title: "Add a column",
    code: `ALTER TABLE users
  ADD COLUMN last_login TIMESTAMP;
UPDATE users
SET last_login = created_at
WHERE last_login IS NULL;`,
  },
  {
    title: "Subquery",
    code: `SELECT name, price
FROM products
WHERE price > (
  SELECT AVG(price)
  FROM products
)
ORDER BY price;`,
  },
  {
    title: "Count per group",
    code: `SELECT country, COUNT(*) AS user_count
FROM users
GROUP BY country
ORDER BY user_count DESC;`,
  },
  {
    title: "Delete old sessions",
    code: `DELETE FROM sessions
WHERE expires_at < CURRENT_TIMESTAMP
  OR user_id IN (
    SELECT id
    FROM users
    WHERE is_active = FALSE
  );`,
  },
  {
    title: "Rank within a group",
    code: `SELECT
  name,
  category,
  price,
  RANK() OVER (
    PARTITION BY category
    ORDER BY price DESC
  ) AS price_rank
FROM products;`,
  },
  {
    title: "Products never ordered",
    code: `SELECT p.name
FROM products AS p
WHERE NOT EXISTS (
  SELECT 1
  FROM order_items AS i
  WHERE i.product_id = p.id
);`,
  },
  {
    title: "Case expression",
    code: `SELECT
  name,
  CASE
    WHEN stock = 0 THEN 'sold out'
    WHEN stock < 10 THEN 'low'
    ELSE 'in stock'
  END AS availability
FROM products;`,
  },
  {
    title: "Users without orders",
    code: `SELECT u.name, u.email
FROM users AS u
LEFT JOIN orders AS o ON o.user_id = u.id
WHERE o.id IS NULL
ORDER BY u.name;`,
  },
  {
    title: "Update rows",
    code: `UPDATE products
SET
  price = price * 0.9,
  updated_at = CURRENT_TIMESTAMP
WHERE category = 'clearance'
  AND stock > 0;`,
  },
  {
    title: "Create a table",
    code: `CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  country VARCHAR(60),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);`,
  },
  {
    title: "Running total",
    code: `SELECT
  day,
  revenue,
  SUM(revenue) OVER (ORDER BY day) AS running_total,
  revenue - LAG(revenue) OVER (ORDER BY day) AS growth
FROM daily_sales
ORDER BY day;`,
  },
  {
    title: "Orders per user",
    code: `SELECT u.name, COUNT(o.id) AS order_count
FROM users AS u
LEFT JOIN orders AS o ON o.user_id = u.id
GROUP BY u.id, u.name
ORDER BY order_count DESC;`,
  },
  {
    title: "Handle missing values",
    code: `SELECT
  name,
  COALESCE(nickname, name) AS display_name,
  NULLIF(TRIM(phone), '') AS phone
FROM users
WHERE deleted_at IS NULL;`,
  },
  {
    title: "Inner join",
    code: `SELECT o.id, u.name, o.total
FROM orders AS o
JOIN users AS u ON u.id = o.user_id
WHERE o.status = 'paid'
ORDER BY o.created_at DESC;`,
  },
  {
    title: "Aggregate functions",
    code: `SELECT
  category,
  COUNT(*) AS items,
  ROUND(AVG(price), 2) AS avg_price,
  MIN(price) AS cheapest,
  MAX(price) AS dearest
FROM products
GROUP BY category;`,
  },
  {
    title: "Create a view",
    code: `CREATE VIEW daily_sales AS
SELECT
  CAST(created_at AS DATE) AS day,
  COUNT(*) AS order_count,
  SUM(total) AS revenue
FROM orders
WHERE status <> 'cancelled'
GROUP BY CAST(created_at AS DATE);`,
  },
  {
    title: "Transaction",
    code: `BEGIN;
UPDATE accounts SET balance = balance - 250 WHERE id = 1;
UPDATE accounts SET balance = balance + 250 WHERE id = 2;
INSERT INTO transfers (from_id, to_id, amount)
VALUES (1, 2, 250);
COMMIT;`,
  },
  {
    title: "Pattern matching",
    code: `SELECT id, name, email
FROM users
WHERE email LIKE '%@example.com'
  AND country IN ('France', 'Spain', 'Italy')
  AND name NOT LIKE 'test%';`,
  },
  {
    title: "Common table expression",
    code: `WITH monthly AS (
  SELECT
    DATE_TRUNC('month', created_at) AS month,
    SUM(total) AS revenue
  FROM orders
  GROUP BY DATE_TRUNC('month', created_at)
)
SELECT month, revenue
FROM monthly
WHERE revenue > 10000
ORDER BY month;`,
  },
  {
    title: "Insert or update",
    code: `INSERT INTO settings (user_id, theme, font_size)
VALUES (42, 'dark', 16)
ON CONFLICT (user_id) DO UPDATE
SET
  theme = EXCLUDED.theme,
  font_size = EXCLUDED.font_size;`,
  },
  {
    title: "Top customers",
    code: `SELECT u.name, SUM(o.total) AS spent
FROM users AS u
JOIN orders AS o ON o.user_id = u.id
WHERE o.created_at >= '2026-01-01'
GROUP BY u.id, u.name
HAVING SUM(o.total) > 500
ORDER BY spent DESC
LIMIT 5;`,
  },
  {
    title: "Insert rows",
    code: `INSERT INTO products (name, price, stock)
VALUES
  ('Notebook', 4.50, 120),
  ('Pencil', 0.80, 500),
  ('Eraser', 1.25, 300);`,
  },
  {
    title: "Keys and an index",
    code: `CREATE TABLE order_items (
  order_id INTEGER NOT NULL REFERENCES orders (id),
  product_id INTEGER NOT NULL REFERENCES products (id),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(10, 2) NOT NULL,
  PRIMARY KEY (order_id, product_id)
);
CREATE INDEX idx_items_product ON order_items (product_id);`,
  },
];
