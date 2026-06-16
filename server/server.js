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
    });
  } catch {
    process.exit(1);
  }
})();

module.exports = app;
