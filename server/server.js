const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const app = express();

// ─── Middleware ───
app.use(cors({
  origin: (origin, callback) => {
    // Allow all origins including null (file://) and localhost
    callback(null, true);
  },
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── Serve frontend static files ───
app.get('/dashboard.html', (req, res) => {
  res.redirect('/topics.html');
});
app.use(express.static(path.join(__dirname, '..')));

// ─── Routes ───
app.use('/api/auth',     require('./routes/auth'));
app.use('/api/topics',   require('./routes/topics'));
app.use('/api/words',    require('./routes/words'));
app.use('/api/progress', require('./routes/progress'));
app.use('/api/reminders',require('./routes/reminders'));

// ─── Health check ───
app.get('/api/health', async (req, res) => {
  const pool = require('./config/db');
  try {
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    res.json({ status: 'ok', db: 'connected', time: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      db: 'disconnected',
      error: err.message,
      time: new Date().toISOString()
    });
  }
});

// ─── 404 handler ───
app.use((req, res) => {
  res.status(404).json({ error: `Không tìm thấy route: ${req.method} ${req.path}` });
});

// ─── Error handler ───
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Lỗi server không xác định' });
});

// ─── Start ───
const PORT = process.env.PORT || 3001;
const { connectWithRetry } = require('./config/db');

(async () => {
  try {
    // Connect to DB and start listening
    await connectWithRetry();

    // Auto-migrate: check and create topic_reminders table if not exists
    try {
      const db = require('./config/db');
      const [columns] = await db.query("SHOW TABLES LIKE 'topic_reminders'");
      if (columns.length === 0) {
        await db.query(`
          CREATE TABLE IF NOT EXISTS topic_reminders (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            topic_id INT NOT NULL,
            reminder_sequence INT DEFAULT 1,
            scheduled_date DATETIME NOT NULL,
            completed BOOLEAN DEFAULT 0,
            completed_at DATETIME DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE,
            INDEX idx_user_date (user_id, scheduled_date),
            INDEX idx_topic_user (topic_id, user_id)
          ) ENGINE=InnoDB CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
        `);
        console.log("ℹ️ Created missing 'topic_reminders' table.");
      }
    } catch (err) {
      console.error("⚠️ Failed to check/create 'topic_reminders' table:", err.message);
    }

    app.listen(PORT, () => {
      console.log(`🚀 VocabMaster API running at http://localhost:${PORT}`);
      console.log(`📋 Endpoints:`);
      console.log(`   POST /api/auth/register`);
      console.log(`   POST /api/auth/login`);
      console.log(`   GET  /api/auth/me`);
      console.log(`   GET|POST /api/topics`);
      console.log(`   GET|PUT|DELETE /api/topics/:id`);
      console.log(`   GET|POST /api/words`);
      console.log(`   POST /api/words/bulk`);
      console.log(`   PUT|DELETE /api/words/:id`);
      console.log(`   GET|PUT /api/progress`);
      console.log(`   POST /api/reminders/init-for-topic (Tạo 5 lần học)`);
      console.log(`   GET  /api/reminders/topic/:topic_id (Lấy tiến độ chủ đề)`);
      console.log(`   GET  /api/reminders (Lấy tất cả lần học)`);
      console.log(`   GET  /api/reminders/summary (Tổng hợp tiến độ học)`);
      console.log(`   PUT  /api/reminders/:id/complete (Đánh dấu hoàn thành)`);
      console.log(`   PUT  /api/reminders/:id/uncomplete (Hủy hoàn thành)`);
      console.log(`   DELETE /api/reminders/topic/:topic_id (Xóa tiến độ chủ đề)`);
    });
  } catch {
    process.exit(1);
  }
})();

module.exports = app;
