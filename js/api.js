// ============================================================
// VocabMaster - API Client (Frontend ↔ Node.js Backend)
// ============================================================

const API_URL = 'http://localhost:3001/api';

const Api = {
  // ─── Internal helper ───
  _token() {
    return localStorage.getItem('vm_token') || '';
  },

  async _req(method, path, body) {
    const opts = {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this._token()}`
      }
    };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(API_URL + path, opts);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Lỗi server');
    return data;
  },

  get:    (path)       => Api._req('GET',    path),
  post:   (path, body) => Api._req('POST',   path, body),
  put:    (path, body) => Api._req('PUT',    path, body),
  delete: (path)       => Api._req('DELETE', path),

  // ─── Auth ───
  auth: {
    register: (data) => Api.post('/auth/register', data),
    login:    (data) => Api.post('/auth/login',    data),
    me:       ()     => Api.get('/auth/me'),
  },

  // ─── Users ───
  users: {
    updateProfile: async (data) => {
      const updated = await Api.put('/auth/profile', data);
      VM.user = updated;
      localStorage.setItem('vm_user', JSON.stringify(updated));
      return updated;
    },
  },

  // ─── Topics ───
  topics: {
    getAll:  ()       => Api.get('/topics'),
    getOne:  (id)     => Api.get(`/topics/${id}`),
    create:  (data)   => Api.post('/topics', data),
    update:  (id, d)  => Api.put(`/topics/${id}`, d),
    delete:  (id)     => Api.delete(`/topics/${id}`),
  },

  // ─── Words ───
  words: {
    getByTopic: (topicId) => Api.get(`/words?topicId=${topicId}`),
    getAll:     ()        => Api.get('/words'),
    create:     (data)    => Api.post('/words', data),
    bulkImport: (topicId, words) => Api.post('/words/bulk', { topic_id: topicId, words }),
    update:     (id, d)   => Api.put(`/words/${id}`, d),
    delete:     (id)      => Api.delete(`/words/${id}`),
  },

  // ─── Progress ───
  progress: {
    get:    ()     => Api.get('/progress'),
    update: (data) => Api.put('/progress', data),
  },

  // ─── Reminders (Spaced Repetition / Learning Progress) ───
  reminders: {
    initForTopic:   (topicId) => Api.post('/reminders/init-for-topic', { topic_id: topicId }),
    getByTopic:     (topicId) => Api.get(`/reminders/topic/${topicId}`),
    getAll:         ()        => Api.get('/reminders'),
    complete:       (id)      => Api.put(`/reminders/${id}/complete`, {}),
    uncomplete:     (id)      => Api.put(`/reminders/${id}/uncomplete`, {}),
    getSummary:     ()        => Api.get('/reminders/summary'),
    deleteByTopic:  (topicId) => Api.delete(`/reminders/topic/${topicId}`),
  },
};

// ─── VM Object (replaces old data.js VM) ───
const VM = {
  user: null,
  topics: [],
  words: [],
  progress: {
    total_words_learned: 0,
    topic_progress: {}
  },

  // Load everything after login
  async init() {
    if (!localStorage.getItem('vm_token')) return false;
    try {
      [this.user, this.topics, this.words] = await Promise.all([
        Api.auth.me(),
        Api.topics.getAll(),
        Api.words.getAll(),
      ]);
      const prog = await Api.progress.get();
      this.progress = {
        total_words_learned: prog.total_words_learned || 0,
        topic_progress: typeof prog.topic_progress === 'string'
          ? JSON.parse(prog.topic_progress) : (prog.topic_progress || {})
      };
      return true;
    } catch (e) {
      console.error('VM.init failed:', e.message);
      localStorage.removeItem('vm_token');
      return false;
    }
  },

  async saveProgress() {
    try {
      await Api.progress.update(this.progress);
    } catch (e) {
      console.error('saveProgress failed:', e.message);
    }
  },

  getTopic(id) { return this.topics.find(t => t.id == id); },
  getTopicWords(topicId) { return this.words.filter(w => w.topic_id == topicId); },

  // SM-2 SRS Algorithm (unchanged)
  sm2(card, quality) {
    let { ease, interval_days: interval } = card;
    ease = ease || 2.5; interval = interval || 0;
    if (quality < 2) { interval = 1; }
    else { if (!interval) interval = 1; else if (interval === 1) interval = 6; else interval = Math.round(interval * ease); }
    ease = Math.max(1.3, ease + 0.1 - (3 - quality) * (0.08 + (3 - quality) * 0.02));
    const nextReview = new Date();
    nextReview.setDate(nextReview.getDate() + interval);
    return { ease, interval_days: interval, next_review: nextReview.toISOString(), status: quality >= 2 ? (interval > 5 ? 'mastered' : 'learning') : 'learning' };
  },

  wordOfTheDay: { en: 'perseverance', ipa: '/ˌpɜː.sɪˈvɪər.əns/', type: 'n.', vi: 'sự kiên trì, bền chí', example: 'Success comes through perseverance.' },
};
