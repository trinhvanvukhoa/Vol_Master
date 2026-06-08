const router = require('express').Router();
const auth = require('../middleware/auth');
const db = require('../config/db');

// ===== 5 LẦN HỌC BẮT BUỘC =====
const STUDY_SESSIONS = [
  { step: 1, label: 'Lần 1 (Lần đầu)' },
  { step: 2, label: 'Lần 2' },
  { step: 3, label: 'Lần 3' },
  { step: 4, label: '1 Tuần' },
  { step: 5, label: 'Hoàn thành chủ đề' }
];

const REMINDER_OFFSETS = {
  1: 0,
  2: 1,
  3: 3,
  4: 7,
  5: 30
};

function formatScheduledDate(step) {
  const offset = REMINDER_OFFSETS[step] || 0;
  const nextDate = new Date();
  nextDate.setHours(0, 0, 0, 0);
  nextDate.setDate(nextDate.getDate() + offset);
  return nextDate.toISOString().slice(0, 19).replace('T', ' ');
}

// ===== POST /api/reminders/init-for-topic =====
// Initialize 5 study session records for a topic (if not exist)
router.post('/init-for-topic', auth, async (req, res) => {
  const { topic_id } = req.body;
  if (!topic_id) return res.status(400).json({ error: 'topic_id là bắt buộc' });

  try {
    // Verify user owns this topic
    const [topics] = await db.query(
      'SELECT id FROM topics WHERE id=? AND user_id=?',
      [topic_id, req.userId]
    );
    if (!topics.length) return res.status(404).json({ error: 'Chủ đề không tồn tại' });

    // Check if records already exist
    const [existing] = await db.query(
      'SELECT COUNT(*) as cnt FROM topic_reminders WHERE topic_id=? AND user_id=?',
      [topic_id, req.userId]
    );

    if (existing[0].cnt >= 5) {
      // Already initialized, return existing
      const [records] = await db.query(
        'SELECT * FROM topic_reminders WHERE topic_id=? AND user_id=? ORDER BY reminder_sequence ASC',
        [topic_id, req.userId]
      );
      return res.json(records);
    }

    // Delete any partial records and recreate
    await db.query(
      'DELETE FROM topic_reminders WHERE topic_id=? AND user_id=?',
      [topic_id, req.userId]
    );

    // Create 5 study session records with spaced scheduled dates
    for (const session of STUDY_SESSIONS) {
      await db.query(
        'INSERT INTO topic_reminders (user_id, topic_id, reminder_sequence, scheduled_date, completed) VALUES (?,?,?,?,0)',
        [req.userId, topic_id, session.step, formatScheduledDate(session.step)]
      );
    }

    const [records] = await db.query(
      'SELECT * FROM topic_reminders WHERE topic_id=? AND user_id=? ORDER BY reminder_sequence ASC',
      [topic_id, req.userId]
    );

    res.status(201).json(records);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// ===== GET /api/reminders/topic/:topic_id =====
// Get all 5 study sessions for a specific topic
router.get('/topic/:topic_id', auth, async (req, res) => {
  try {
    // Verify user owns this topic
    const [topics] = await db.query(
      'SELECT id FROM topics WHERE id=? AND user_id=?',
      [req.params.topic_id, req.userId]
    );
    if (!topics.length) return res.status(404).json({ error: 'Chủ đề không tồn tại' });

    const [records] = await db.query(
      'SELECT * FROM topic_reminders WHERE topic_id=? AND user_id=? ORDER BY reminder_sequence ASC',
      [req.params.topic_id, req.userId]
    );

    // If no records exist, auto-init
    if (records.length === 0) {
      for (const session of STUDY_SESSIONS) {
        await db.query(
          'INSERT INTO topic_reminders (user_id, topic_id, reminder_sequence, scheduled_date, completed) VALUES (?,?,?,?,0)',
          [req.userId, req.params.topic_id, session.step, formatScheduledDate(session.step)]
        );
      }
      const [newRecords] = await db.query(
        'SELECT * FROM topic_reminders WHERE topic_id=? AND user_id=? ORDER BY reminder_sequence ASC',
        [req.params.topic_id, req.userId]
      );
      return res.json(newRecords);
    }

    res.json(records);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// ===== GET /api/reminders/pending =====
// Get reminders due today or earlier for current user
router.get('/pending', auth, async (req, res) => {
  try {
    const [pending] = await db.query(
      `SELECT tr.*, t.name as topic_name, t.icon, t.color
       FROM topic_reminders tr
       JOIN topics t ON t.id = tr.topic_id
       WHERE tr.user_id = ?
         AND tr.completed = 0
         AND DATE(tr.scheduled_date) <= CURDATE()
       ORDER BY tr.scheduled_date ASC, tr.topic_id ASC`,
      [req.userId]
    );
    res.json(pending);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// ===== GET /api/reminders =====
// Get all reminders for current user (all topics)
router.get('/', auth, async (req, res) => {
  try {
    const [reminders] = await db.query(
      `SELECT tr.*, t.name as topic_name, t.icon, t.color
       FROM topic_reminders tr
       JOIN topics t ON t.id = tr.topic_id
       WHERE tr.user_id = ?
       ORDER BY tr.topic_id, tr.reminder_sequence ASC`,
      [req.userId]
    );
    res.json(reminders);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// ===== PUT /api/reminders/:id/complete =====
// Mark a study session as completed (manual confirmation)
router.put('/:id/complete', auth, async (req, res) => {
  try {
    // Verify user owns this reminder
    const [remindRows] = await db.query(
      'SELECT id, topic_id, reminder_sequence FROM topic_reminders WHERE id=? AND user_id=?',
      [req.params.id, req.userId]
    );
    if (!remindRows.length) return res.status(404).json({ error: 'Bản ghi không tồn tại' });

    const reminderInfo = remindRows[0];

    // Check sequential order: previous sessions must be completed first
    if (reminderInfo.reminder_sequence > 1) {
      const [prevSessions] = await db.query(
        'SELECT COUNT(*) as cnt FROM topic_reminders WHERE topic_id=? AND user_id=? AND reminder_sequence < ? AND completed = 0',
        [reminderInfo.topic_id, req.userId, reminderInfo.reminder_sequence]
      );
      if (prevSessions[0].cnt > 0) {
        return res.status(400).json({ error: 'Bạn cần hoàn thành các lần học trước đó trước!' });
      }
    }

    const now = new Date();
    await db.query(
      'UPDATE topic_reminders SET completed=1, completed_at=? WHERE id=?',
      [now, req.params.id]
    );

    const [updated] = await db.query('SELECT * FROM topic_reminders WHERE id=?', [req.params.id]);
    res.json(updated[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// ===== PUT /api/reminders/:id/uncomplete =====
// Undo completion of a study session
router.put('/:id/uncomplete', auth, async (req, res) => {
  try {
    const [remindRows] = await db.query(
      'SELECT id, topic_id, reminder_sequence FROM topic_reminders WHERE id=? AND user_id=?',
      [req.params.id, req.userId]
    );
    if (!remindRows.length) return res.status(404).json({ error: 'Bản ghi không tồn tại' });

    const reminderInfo = remindRows[0];

    // Also uncomplete all subsequent sessions
    await db.query(
      'UPDATE topic_reminders SET completed=0, completed_at=NULL WHERE topic_id=? AND user_id=? AND reminder_sequence >= ?',
      [reminderInfo.topic_id, req.userId, reminderInfo.reminder_sequence]
    );

    const [records] = await db.query(
      'SELECT * FROM topic_reminders WHERE topic_id=? AND user_id=? ORDER BY reminder_sequence ASC',
      [reminderInfo.topic_id, req.userId]
    );
    res.json(records);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// ===== DELETE /api/reminders/topic/:topic_id =====
// Delete all records for a topic (when topic is deleted)
router.delete('/topic/:topic_id', auth, async (req, res) => {
  try {
    const [topics] = await db.query(
      'SELECT id FROM topics WHERE id=? AND user_id=?',
      [req.params.topic_id, req.userId]
    );
    if (!topics.length) return res.status(404).json({ error: 'Chủ đề không tồn tại' });

    await db.query(
      'DELETE FROM topic_reminders WHERE topic_id=? AND user_id=?',
      [req.params.topic_id, req.userId]
    );
    res.json({ message: 'Đã xóa tất cả bản ghi tiến độ cho chủ đề' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// ===== GET /api/reminders/summary =====
// Get progress summary for all topics (used by topics.html)
router.get('/summary', auth, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT topic_id, 
              COUNT(*) as total, 
              SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) as completed
       FROM topic_reminders 
       WHERE user_id = ?
       GROUP BY topic_id`,
      [req.userId]
    );
    // Return as { topic_id: { total, completed } }
    const summary = {};
    rows.forEach(r => {
      summary[r.topic_id] = { total: r.total, completed: r.completed };
    });
    res.json(summary);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

module.exports = router;
