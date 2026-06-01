const mysql = require('mysql2/promise');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'vocabmaster',
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4'
});

const DEFAULT_RETRIES = Number(process.env.DB_CONNECT_RETRIES) || 15;
const DEFAULT_DELAY_MS = Number(process.env.DB_CONNECT_DELAY_MS) || 2000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Đợi MySQL sẵn sàng (hữu ích khi XAMPP vừa bật). */
async function connectWithRetry(
  maxRetries = DEFAULT_RETRIES,
  delayMs = DEFAULT_DELAY_MS
) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const conn = await pool.getConnection();
      await conn.ping();
      conn.release();
      console.log('✅ MySQL connected successfully!');
      return;
    } catch (err) {
      const suffix =
        attempt < maxRetries
          ? ` — thử lại sau ${delayMs / 1000}s (${attempt}/${maxRetries})`
          : '';
      console.error(`❌ MySQL: ${err.message}${suffix}`);
      if (attempt === maxRetries) {
        console.error('   Gợi ý: bật MySQL trong XAMPP, hoặc chạy: npm run check:db');
        throw err;
      }
      await sleep(delayMs);
    }
  }
}

module.exports = pool;
module.exports.connectWithRetry = connectWithRetry;
