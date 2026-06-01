const router = require('express').Router();
const auth = require('../middleware/auth');
const db = require('../config/db');

// GET /api/progress
router.get('/', auth, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM user_progress WHERE user_id=?', [req.userId]);
    if (!rows.length) {
      await db.query('INSERT INTO user_progress (user_id) VALUES (?)', [req.userId]);
      return res.json({ user_id: req.userId, streak:0, total_words_learned:0, today_words:0, daily_goal:10, topic_progress:'{}', achievements:'[]' });
    }
    const p = rows[0];
    // Auto-reset today_words if last study was not today
    const today = new Date().toISOString().split('T')[0];
    if (p.last_study_date && p.last_study_date.toISOString?.().split('T')[0] !== today) {
      p.today_words = 0;
    }
    res.json(p);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// PUT /api/progress
router.put('/', auth, async (req, res) => {
  const { streak, total_words_learned, today_words, daily_goal, study_days, weekly_data, topic_progress, achievements } = req.body;
  try {
    const today = new Date().toISOString().split('T')[0];
    await db.query(
      `UPDATE user_progress SET
        streak=?, total_words_learned=?, today_words=?, daily_goal=?,
        last_study_date=?, study_days=?, weekly_data=?, topic_progress=?, achievements=?
       WHERE user_id=?`,
      [streak||0, total_words_learned||0, today_words||0, daily_goal||10,
       today,
       JSON.stringify(study_days||[]),
       JSON.stringify(weekly_data||[]),
       JSON.stringify(topic_progress||{}),
       JSON.stringify(achievements||[]),
       req.userId]
    );
    res.json({ message: 'Đã cập nhật tiến độ' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

module.exports = router;
