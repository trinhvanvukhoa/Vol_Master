const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

// POST /api/auth/register
router.post('/register', async (req, res) => {
  const { name, email, password, avatar } = req.body;
  if (!name || !email || !password)
    return res.status(400).json({ error: 'Vui lòng điền đầy đủ thông tin' });

  try {
    const [exists] = await db.query('SELECT id FROM users WHERE email=?', [email]);
    if (exists.length) return res.status(409).json({ error: 'Email đã được sử dụng' });

    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      'INSERT INTO users (name, email, password_hash, avatar) VALUES (?,?,?,?)',
      [name, email, hash, avatar || '😊']
    );
    const userId = result.insertId;

    // Create default progress row
    await db.query('INSERT INTO user_progress (user_id) VALUES (?)', [userId]);

    // Seed default topics directly via Node.js
    const defaultTopics = [
      [userId, 'Animals', 'Các loài động vật phổ biến', '🐾', '#FF6B6B', '#FFF0F0', 'https://images.unsplash.com/photo-1474511320723-9a56873867b5?w=400&q=80', 'Beginner'],
      [userId, 'Food & Drinks', 'Thức ăn và đồ uống', '🍕', '#FF9F43', '#FFF5E6', 'https://images.unsplash.com/photo-1567620905732-2d1ec7ab7445?w=400&q=80', 'Beginner'],
      [userId, 'Technology', 'Công nghệ và kỹ thuật số', '💻', '#6C5CE7', '#F3F0FF', 'https://images.unsplash.com/photo-1518770660439-4636190af475?w=400&q=80', 'Advanced']
    ];
    await db.query(
      'INSERT INTO topics (user_id, name, description, icon, color, bg, image, level) VALUES ?',
      [defaultTopics]
    );

    const token = jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES });
    res.json({ token, user: { id: userId, name, email, avatar: avatar || '😊', level: 'Beginner' } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password)
    return res.status(400).json({ error: 'Vui lòng điền email và mật khẩu' });

  try {
    const [rows] = await db.query('SELECT * FROM users WHERE email=?', [email]);
    if (!rows.length) return res.status(401).json({ error: 'Email không tồn tại' });

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Mật khẩu không đúng' });

    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES });
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, avatar: user.avatar, level: user.level }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// GET /api/auth/me
const authMiddleware = require('../middleware/auth');
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id,name,email,avatar,level,created_at FROM users WHERE id=?', [req.userId]);
    if (!rows.length) return res.status(404).json({ error: 'Không tìm thấy người dùng' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// PUT /api/auth/profile
router.put('/profile', authMiddleware, async (req, res) => {
  const { name, avatar, level } = req.body;
  try {
    const updates = [];
    const params = [];
    
    if (name !== undefined) {
      updates.push('name = ?');
      params.push(name);
    }
    if (avatar !== undefined) {
      updates.push('avatar = ?');
      params.push(avatar);
    }
    if (level !== undefined) {
      updates.push('level = ?');
      params.push(level);
    }
    
    if (updates.length === 0) {
      return res.status(400).json({ error: 'Không có thông tin thay đổi' });
    }
    
    params.push(req.userId);
    await db.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
    
    const [rows] = await db.query('SELECT id,name,email,avatar,level,created_at FROM users WHERE id=?', [req.userId]);
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server khi cập nhật profile' });
  }
});

module.exports = router;
