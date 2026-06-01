const router = require('express').Router();
const auth = require('../middleware/auth');
const db = require('../config/db');

// GET /api/topics  - get all topics of current user
router.get('/', auth, async (req, res) => {
  try {
    const [topics] = await db.query(
      `SELECT t.*, COUNT(w.id) as words
       FROM topics t
       LEFT JOIN words w ON w.topic_id = t.id
       WHERE t.user_id = ?
       GROUP BY t.id
       ORDER BY t.created_at DESC`,
      [req.userId]
    );
    res.json(topics);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// GET /api/topics/:id
router.get('/:id', auth, async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT * FROM topics WHERE id=? AND user_id=?',
      [req.params.id, req.userId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Không tìm thấy chủ đề' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// POST /api/topics
router.post('/', auth, async (req, res) => {
  const { name, description, icon, color, bg, image, level } = req.body;
  if (!name) return res.status(400).json({ error: 'Tên chủ đề không được trống' });

  try {
    const [result] = await db.query(
      'INSERT INTO topics (user_id,name,description,icon,color,bg,image,level) VALUES (?,?,?,?,?,?,?,?)',
      [req.userId, name, description||'', icon||'📚', color||'#4A90D9', bg||'#EFF6FF', image||'', level||'Beginner']
    );

    // Auto-create 5 progress sessions
    const STUDY_SESSIONS = [1, 2, 3, 4, 5];
    for (const step of STUDY_SESSIONS) {
      await db.query(
        'INSERT INTO topic_reminders (user_id, topic_id, reminder_sequence, scheduled_date, completed) VALUES (?,?,?,NOW(),0)',
        [req.userId, result.insertId, step]
      );
    }

    const [newTopic] = await db.query('SELECT * FROM topics WHERE id=?', [result.insertId]);
    res.status(201).json(newTopic[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// PUT /api/topics/:id
router.put('/:id', auth, async (req, res) => {
  const { name, description, icon, color, bg, image, level } = req.body;
  try {
    const [rows] = await db.query('SELECT id FROM topics WHERE id=? AND user_id=?', [req.params.id, req.userId]);
    if (!rows.length) return res.status(404).json({ error: 'Không tìm thấy chủ đề' });

    await db.query(
      'UPDATE topics SET name=?,description=?,icon=?,color=?,bg=?,image=?,level=? WHERE id=?',
      [name, description, icon, color, bg, image, level, req.params.id]
    );
    const [updated] = await db.query('SELECT * FROM topics WHERE id=?', [req.params.id]);
    res.json(updated[0]);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// DELETE /api/topics/:id
router.delete('/:id', auth, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id FROM topics WHERE id=? AND user_id=?', [req.params.id, req.userId]);
    if (!rows.length) return res.status(404).json({ error: 'Không tìm thấy chủ đề' });

    await db.query('DELETE FROM topics WHERE id=?', [req.params.id]);
    res.json({ message: 'Đã xóa chủ đề' });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

module.exports = router;
