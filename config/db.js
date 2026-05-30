const mysql = require("mysql2/promise");

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "secure_notes",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  timezone: "+00:00",
});

const connectDB = async () => {
  try {
    const conn = await pool.getConnection();
    console.log("MySQL Connected:", conn.config.host);
    conn.release();
    await createTables();
  } catch (err) {
    console.error("❌ MySQL connection failed:", err.message);
    process.exit(1);
  }
};

const createTables = async () => {
  const createUsers = `
    CREATE TABLE IF NOT EXISTS users (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      name        VARCHAR(100)  NOT NULL,
      email       VARCHAR(191)  NOT NULL UNIQUE,
      password    VARCHAR(255)  NOT NULL,
      refresh_token TEXT        DEFAULT NULL,
      created_at  DATETIME      DEFAULT CURRENT_TIMESTAMP,
      updated_at  DATETIME      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `;

  const createNotes = `
    CREATE TABLE IF NOT EXISTS notes (
      id                INT AUTO_INCREMENT PRIMARY KEY,
      user_id           INT          NOT NULL,
      title             VARCHAR(200) NOT NULL,
      encrypted_content LONGTEXT     NOT NULL,
      preview           VARCHAR(500) DEFAULT '',
      created_at        DATETIME     DEFAULT CURRENT_TIMESTAMP,
      updated_at        DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      INDEX idx_user_id (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `;

  await pool.execute(createUsers);
  await pool.execute(createNotes);
  console.log("Tables ready (users, notes)");
};

module.exports = { pool, connectDB };
