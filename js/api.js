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
    initForTopic:   async (topicId) => ({}),
    getByTopic:     async (topicId) => [],
    getAll:         async ()        => [],
    getPending:     async ()        => {
      if (window.VM && window.VM.reminders) {
        return window.VM.reminders.getDue();
      }
      return [];
    },
    complete:       async (id)      => ({}),
    uncomplete:     async (id)      => ({}),
    getSummary:     async ()        => ({}),
    deleteByTopic:  async (topicId) => ({}),
  },
};

// ─── VM Object (replaces old data.js VM) ───
const VM = window.VM || {};
window.VM = VM;
Object.assign(VM, {
  user: null,
  topics: [],
  words: [],
  progress: {
    total_words_learned: 0,
    topic_progress: {}
  },
  progressSummary: {},
  pendingReminders: [],

  // Load everything after login
  async init() {
    if (!localStorage.getItem('vm_token')) return false;
    try {
      [this.user, this.topics, this.words, this.progressSummary, this.pendingReminders] = await Promise.all([
        Api.auth.me(),
        Api.topics.getAll(),
        Api.words.getAll(),
        Api.reminders.getSummary().catch(err => {
          console.error('Lỗi tải tiến độ học chủ đề:', err);
          return {};
        }),
        Api.reminders.getPending().catch(err => {
          console.error('Lỗi tải danh sách ôn tập hôm nay:', err);
          return [];
        })
      ]);
      const prog = await Api.progress.get();
      this.progress = {
        ...prog,
        total_words_learned: prog.total_words_learned || 0,
        topic_progress: typeof prog.topic_progress === 'string'
          ? JSON.parse(prog.topic_progress) : (prog.topic_progress || {})
      };

      // Tự động thiết lập sự kiện Header và kết xuất thông báo
      setTimeout(() => {
        this.setupGlobalHeader();
      }, 0);

      return true;
    } catch (e) {
      console.error('VM.init failed:', e.message);
      localStorage.removeItem('vm_token');
      return false;
    }
  },

  setupGlobalHeader() {
    if (window.__globalHeaderBound) {
      // Nếu đã gán sự kiện trước đó, chỉ cần render lại thông báo mới nhất
      this.renderGlobalNotifications();
      return;
    }
    window.__globalHeaderBound = true;

    // Đăng ký bộ lắng nghe click duy nhất trên document cho chuông và avatar
    document.addEventListener('click', (e) => {
      const notifBtn = document.getElementById('notifBtn');
      const notifDropdown = document.getElementById('notifDropdown');
      const avatarBtn = document.getElementById('avatarBtn');
      const userDropdown = document.getElementById('userDropdown');

      // 1. Click vào chuông thông báo
      if (notifBtn && notifBtn.contains(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        if (notifDropdown) {
          const isOpen = notifDropdown.classList.contains('open');
          if (userDropdown) userDropdown.classList.remove('open');
          if (!isOpen) {
            notifDropdown.classList.add('open');
            if (window.VM && window.VM.reminders) {
              window.VM.reminders.markAllRead();
              window.VM.reminders.renderBell();
            }
          } else {
            notifDropdown.classList.remove('open');
          }
        }
      }
      // 2. Click vào nút avatar tài khoản
      else if (avatarBtn && avatarBtn.contains(e.target)) {
        e.preventDefault();
        e.stopPropagation();
        if (userDropdown) userDropdown.classList.toggle('open');
        if (notifDropdown) notifDropdown.classList.remove('open');
      }
      // 3. Click bên trong dropdown thông báo hoặc dropdown avatar
      else if (
        (notifDropdown && notifDropdown.contains(e.target)) ||
        (userDropdown && userDropdown.contains(e.target))
      ) {
        // Giữ nguyên sự kiện để người dùng click link bên trong
      }
      // 4. Click ra ngoài
      else {
        if (notifDropdown) notifDropdown.classList.remove('open');
        if (userDropdown) userDropdown.classList.remove('open');
      }
    });

    this.renderGlobalNotifications();
  },

  renderGlobalNotifications() {
    if (window.VM && window.VM.reminders) {
      window.VM.reminders.renderBell();
      return;
    }
    const notifList = document.getElementById('notifList');
    const notifBadge = document.getElementById('notifBadge');
    if (!notifList || !notifBadge) return;

    const items = this.pendingReminders || [];

    if (!items.length) {
      notifList.innerHTML = '<div class="notif-empty">Hôm nay không có chủ đề cần ôn lại.</div>';
      notifBadge.style.display = 'none';
      notifBadge.classList.add('hidden');
      return;
    }

    notifList.innerHTML = items.map(it => {
      const schedule = it.scheduled_date ? new Date(it.scheduled_date).toLocaleDateString('vi-VN') : '';
      return `
      <div class="notif-item">
        <div style="flex: 1; min-width: 0;">
          <div class="notif-item-title" title="${it.topic_name}">${it.topic_name}</div>
          <div class="notif-item-sub">Ôn tập ${schedule ? 'ngày ' + schedule : 'hôm nay'}</div>
        </div>
        <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex-shrink: 0;">
          <a href="topic-detail.html?id=${it.topic_id}" class="notif-btn-study">Chi tiết</a>
          <a href="study.html?topicId=${it.topic_id}" class="notif-btn-detail">Học ngay</a>
        </div>
      </div>`;
    }).join('');

    notifBadge.textContent = items.length;
    notifBadge.style.display = 'block';
    notifBadge.classList.remove('hidden');

    notifBadge.textContent = items.length;
    notifBadge.style.display = 'block';
    notifBadge.classList.remove('hidden');
  },

  async refreshPendingReminders() {
    try {
      this.pendingReminders = await Api.reminders.getPending();
    } catch (err) {
      console.error('Lỗi làm mới danh sách ôn tập hôm nay:', err);
      this.pendingReminders = [];
    }
    this.renderGlobalNotifications();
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
});
