/**
 * VocabMaster — Spaced Repetition Reminder System
 * ─────────────────────────────────────────────────
 * When a user confirms completing a topic study session (step 1 = first time),
 * the system schedules review reminders at:
 *   • +1 day
 *   • +2 days
 *   • +3 days
 *   • +7 days  (1 week)
 *   • +30 days (1 month)
 *
 * Reminders are stored in localStorage under key 'vm_reminders'.
 * They are displayed in the header bell dropdown.
 */

(function () {
  const STORAGE_KEY = 'vm_reminders';

  /** Offsets in days for each review stage */
  const STAGES = [
    { seq: 1, offsetDays: 1,  label: 'Ôn lại sau 1 ngày'  },
    { seq: 2, offsetDays: 2,  label: 'Ôn lại sau 2 ngày'  },
    { seq: 3, offsetDays: 3,  label: 'Ôn lại sau 3 ngày'  },
    { seq: 4, offsetDays: 7,  label: 'Ôn lại sau 1 tuần'  },
    { seq: 5, offsetDays: 30, label: 'Ôn lại sau 1 tháng' },
  ];

  /** Load all reminders from localStorage */
  function load() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch { return []; }
  }

  /** Persist reminders to localStorage */
  function save(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  /**
   * Create spaced-repetition reminders for a topic.
   * Only schedules if no reminders already exist for this topic (first completion).
   * @param {string|number} topicId
   * @param {string} topicName
   */
  function scheduleForTopic(topicId, topicName) {
    const list = load();
    const tid = String(topicId);

    // Prevent duplicates — only schedule once per topic
    const existing = list.filter(r => String(r.topicId) === tid);
    if (existing.length > 0) return;

    const now = new Date();

    STAGES.forEach(stage => {
      const dueDate = new Date(now);
      dueDate.setDate(dueDate.getDate() + stage.offsetDays);
      list.push({
        id: `${tid}_${stage.seq}_${Date.now()}`,
        topicId: tid,
        topicName: topicName,
        seq: stage.seq,
        label: stage.label,
        dueDate: dueDate.toISOString(),
        read: false,
        done: false,
      });
    });

    save(list);
  }

  /**
   * Returns reminders that are due today or overdue and not yet done.
   */
  function getDue() {
    const list = load();
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    return list.filter(r => !r.done && new Date(r.dueDate) <= today);
  }

  /**
   * Returns ALL reminders (for showing the full list in the bell panel).
   */
  function getAll() {
    return load();
  }

  /** Count of unread due reminders */
  function unreadDueCount() {
    return getDue().filter(r => !r.read).length;
  }

  /** Mark a reminder as read */
  function markRead(id) {
    const list = load();
    const r = list.find(r => r.id === id);
    if (r) { r.read = true; save(list); }
  }

  /** Mark a reminder as done (user confirmed review) */
  function markDone(id) {
    const list = load();
    const r = list.find(r => r.id === id);
    if (r) { r.done = true; r.read = true; save(list); }
  }

  /** Mark all due reminders as read */
  function markAllRead() {
    const list = load();
    const today = new Date(); today.setHours(23, 59, 59, 999);
    list.forEach(r => { if (!r.done && new Date(r.dueDate) <= today) r.read = true; });
    save(list);
  }

  /**
   * Format a dueDate ISO string to a human-readable relative label.
   */
  function relativeTime(isoStr) {
    const due = new Date(isoStr);
    const now = new Date();
    const diffMs = due - now;
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return `Quá hạn ${Math.abs(diffDays)} ngày`;
    if (diffDays === 0) return 'Hôm nay';
    if (diffDays === 1) return 'Ngày mai';
    return `Còn ${diffDays} ngày`;
  }

  // ── Expose namespace ──────────────────────────────────────────────────────
  window.VM = window.VM || {};
  window.VM.reminders = {
    scheduleForTopic,
    getDue,
    getAll,
    unreadDueCount,
    markRead,
    markDone,
    markAllRead,
    relativeTime,
  };

  // ── Auto-render bell badge & dropdown on DOMContentLoaded ─────────────────
  function renderBell() {
    const badge  = document.getElementById('notifBadge');
    const listEl = document.getElementById('notifList');
    if (!badge || !listEl) return;

    const due   = window.VM.reminders.getDue();
    const unread = due.filter(r => !r.read).length;

    // Badge
    if (unread > 0) {
      badge.textContent = unread > 9 ? '9+' : unread;
      badge.style.display = 'flex';
    } else {
      badge.style.display = 'none';
    }

    // Dropdown list
    if (due.length === 0) {
      listEl.innerHTML = `
        <div class="notif-empty">Hôm nay không có chủ đề cần ôn lại.</div>`;
      return;
    }

    listEl.innerHTML = due.map(r => `
      <div id="rmd-${r.id}" class="notif-item" style="
        display: flex; align-items: center; gap: 14px; padding: 16px 20px;
        background: ${r.read ? 'transparent' : 'rgba(37,99,235,0.04)'};
        cursor: pointer; transition: background 0.2s;
      " onclick="window.VM.reminders._handleClick('${r.id}')">
        <div style="
          width: 42px; height: 42px; border-radius: 12px; flex-shrink: 0;
          background: rgba(37, 99, 235, 0.08); color: var(--primary, #2563eb);
          display: flex; align-items: center; justify-content: center; font-size: 1.35rem;
        ">
          <i class="ph ph-book-open"></i>
        </div>
        <div style="flex: 1; min-width: 0;">
          <div class="notif-item-title" style="font-size: 0.95rem; font-weight: 700; color: var(--text, #1e293b); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${r.topicName}">
            ${r.topicName}
          </div>
          <div class="notif-item-sub" style="font-size: 0.8rem; margin-top: 4px; color: var(--text-secondary, #64748b); font-weight: 500;">
            ${r.label} &middot; <span style="color: #6366f1; font-weight: 600;">${window.VM.reminders.relativeTime(r.dueDate)}</span>
          </div>
        </div>
        <div style="flex-shrink: 0;">
          <span class="notif-btn-study" style="padding: 6px 14px; font-size: 0.8rem; border-radius: 8px; font-weight: 700; white-space: nowrap;">Học ngay</span>
        </div>
      </div>
    `).join('');
  }

  // Handle click on a reminder item
  window.VM = window.VM || {};
  window.VM.reminders._handleClick = function(id) {
    const list = window.VM.reminders.getAll();
    const r = list.find(r => r.id === id);
    if (!r) return;
    window.VM.reminders.markRead(id);
    renderBell();
    // Navigate to the topic
    window.location.href = `topic-detail.html?id=${r.topicId}`;
  };

  // Auto-render bell badge & dropdown
  if (document.readyState !== 'loading') {
    renderBell();
  } else {
    document.addEventListener('DOMContentLoaded', renderBell);
  }
})();
