const router = require('express').Router();
const auth = require('../middleware/auth');
const db = require('../config/db');

// GET /api/words?topicId=X  - get words by topic
router.get('/', auth, async (req, res) => {
  try {
    const { topicId } = req.query;
    let sql = `SELECT w.* FROM words w 
               JOIN topics t ON t.id = w.topic_id 
               WHERE t.user_id = ?`;
    const params = [req.userId];
    if (topicId) { sql += ' AND w.topic_id = ?'; params.push(topicId); }
    sql += ' ORDER BY w.created_at ASC';
    const [words] = await db.query(sql, params);
    res.json(words);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// POST /api/words - create one word
router.post('/', auth, async (req, res) => {
  const { topic_id, en, vi, ipa, type, example, image, audio, synonyms, antonyms } = req.body;
  if (!topic_id || !en || !vi)
    return res.status(400).json({ error: 'topic_id, en, vi là bắt buộc' });

  try {
    const [topicCheck] = await db.query('SELECT id FROM topics WHERE id=? AND user_id=?', [topic_id, req.userId]);
    if (!topicCheck.length) return res.status(403).json({ error: 'Không có quyền thêm vào chủ đề này' });

    let finalAudio = audio || '';
    if (!finalAudio && en) {
      finalAudio = `https://dict.youdao.com/dictvoice?type=2&audio=${encodeURIComponent(en.trim())}`;
    }

    const [result] = await db.query(
      'INSERT INTO words (topic_id,en,vi,ipa,type,example,image,audio,synonyms,antonyms) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [topic_id, en.trim(), vi.trim(), ipa||'', type||'n.', example||'', image||'', finalAudio,
       JSON.stringify(synonyms||[]), JSON.stringify(antonyms||[])]
    );
    const [word] = await db.query('SELECT * FROM words WHERE id=?', [result.insertId]);
    res.status(201).json(word[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// POST /api/words/bulk - import many words from JSON
router.post('/bulk', auth, async (req, res) => {
  const { topic_id, words } = req.body;
  if (!topic_id || !Array.isArray(words))
    return res.status(400).json({ error: 'topic_id và words[] là bắt buộc' });

  try {
    const [topicCheck] = await db.query('SELECT id FROM topics WHERE id=? AND user_id=?', [topic_id, req.userId]);
    if (!topicCheck.length) return res.status(403).json({ error: 'Không có quyền' });

    let added = 0, skipped = 0;
    for (const w of words) {
      if (!w.en || !w.vi) { skipped++; continue; }
      let finalAudio = w.audio || '';
      if (!finalAudio) {
        finalAudio = `https://dict.youdao.com/dictvoice?type=2&audio=${encodeURIComponent(w.en.trim())}`;
      }
      await db.query(
        'INSERT INTO words (topic_id,en,vi,ipa,type,example,image,audio,synonyms,antonyms) VALUES (?,?,?,?,?,?,?,?,?,?)',
        [topic_id, w.en.trim(), w.vi.trim(), w.ipa||'', w.type||'n.', w.example||'',
         w.image||'', finalAudio, JSON.stringify(w.synonyms||[]), JSON.stringify(w.antonyms||[])]
      );
      added++;
    }
    res.json({ added, skipped, message: `Import thành công ${added} từ vựng` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// PUT /api/words/:id - update a word
router.put('/:id', auth, async (req, res) => {
  const { en, vi, ipa, type, example, image, audio, synonyms, antonyms, status, ease, interval_days, next_review } = req.body;
  try {
    const [rows] = await db.query(
      'SELECT w.* FROM words w JOIN topics t ON t.id=w.topic_id WHERE w.id=? AND t.user_id=?',
      [req.params.id, req.userId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Không tìm thấy từ vựng hoặc không có quyền' });
    const existing = rows[0];

    const finalEn = en !== undefined ? en.trim() : existing.en;
    const finalVi = vi !== undefined ? vi.trim() : existing.vi;
    const finalIpa = ipa !== undefined ? ipa.trim() : existing.ipa;
    const finalType = type !== undefined ? type.trim() : existing.type;
    const finalExample = example !== undefined ? example.trim() : existing.example;
    const finalImage = image !== undefined ? image.trim() : existing.image;
    
    let finalAudio = audio !== undefined ? audio.trim() : existing.audio;
    if (!finalAudio && finalEn) {
      finalAudio = `https://dict.youdao.com/dictvoice?type=2&audio=${encodeURIComponent(finalEn)}`;
    }

    const finalSynonyms = synonyms !== undefined ? JSON.stringify(synonyms) : JSON.stringify(existing.synonyms || []);
    const finalAntonyms = antonyms !== undefined ? JSON.stringify(antonyms) : JSON.stringify(existing.antonyms || []);
    
    const finalStatus = status !== undefined ? status : existing.status;
    const finalEase = ease !== undefined ? ease : existing.ease;
    const finalInterval = interval_days !== undefined ? interval_days : existing.interval_days;
    const finalNextReview = next_review !== undefined ? next_review : existing.next_review;

    await db.query(
      `UPDATE words SET en=?,vi=?,ipa=?,type=?,example=?,image=?,audio=?,
       synonyms=?,antonyms=?,status=?,ease=?,interval_days=?,next_review=? WHERE id=?`,
      [finalEn, finalVi, finalIpa, finalType, finalExample, finalImage, finalAudio,
       finalSynonyms, finalAntonyms, finalStatus, finalEase, finalInterval, finalNextReview, req.params.id]
    );
    const [updated] = await db.query('SELECT * FROM words WHERE id=?', [req.params.id]);
    res.json(updated[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Lỗi server' });
  }
});

// DELETE /api/words/:id
router.delete('/:id', auth, async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT w.id FROM words w JOIN topics t ON t.id=w.topic_id WHERE w.id=? AND t.user_id=?',
      [req.params.id, req.userId]
    );
    if (!rows.length) return res.status(404).json({ error: 'Không tìm thấy từ vựng' });
    await db.query('DELETE FROM words WHERE id=?', [req.params.id]);
    res.json({ message: 'Đã xóa từ vựng' });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi server' });
  }
});

module.exports = router;
