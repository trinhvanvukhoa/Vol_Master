#!/usr/bin/env node
/**
 * Đợi MySQL sẵn sàng trước khi chạy server (tránh lỗi khi XAMPP vừa bật).
 * Dùng: node scripts/wait-for-mysql.js
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mysql = require('mysql2/promise');

const host = process.env.DB_HOST || 'localhost';
const port = Number(process.env.DB_PORT) || 3306;
const user = process.env.DB_USER || 'root';
const password = process.env.DB_PASSWORD || '';
const database = process.env.DB_NAME || 'vocabmaster';
const maxAttempts = Number(process.env.DB_WAIT_ATTEMPTS) || 30;
const delayMs = Number(process.env.DB_WAIT_DELAY_MS) || 2000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log(`⏳ Đang đợi MySQL tại ${host}:${port} (tối đa ${maxAttempts} lần)...`);

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const conn = await mysql.createConnection({
        host,
        port,
        user,
        password,
        database,
        connectTimeout: 5000
      });
      await conn.ping();
      await conn.end();
      console.log('✅ MySQL đã sẵn sàng.');
      process.exit(0);
    } catch (err) {
      const hint =
        err.code === 'ECONNREFUSED'
          ? ' — MySQL chưa chạy? Mở XAMPP và Start MySQL.'
          : err.code === 'ER_ACCESS_DENIED_ERROR'
            ? ' — Sai user/password trong server/.env'
            : '';
      console.log(`   [${attempt}/${maxAttempts}] ${err.message}${hint}`);
      if (attempt < maxAttempts) await sleep(delayMs);
    }
  }

  console.error('\n❌ Không kết nối được MySQL.');
  console.error('   Chạy: npm run check:db');
  console.error('   Hoặc bật MySQL trong XAMPP Control Panel rồi thử lại.\n');
  process.exit(1);
}

main();
