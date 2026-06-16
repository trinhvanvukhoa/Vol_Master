/**
 * speak.js - Bộ phát âm tiếng Anh chất lượng cao
 * Thứ tự ưu tiên:
 *  1. Audio URL đã lưu trong DB (nếu có)
 *  2. Google Translate TTS (giọng tự nhiên, bỏ qua nếu chạy offline/localhost/Safari để tránh CORS & mất user gesture)
 *  3. Youdao TTS (dự phòng)
 *  4. Web Speech API với giọng tốt nhất tìm được (dự phòng cuối, chạy tức thì & đồng bộ)
 */

const SpeakTTS = (() => {
  let _voicesLoaded = false;

  // Kiểm tra môi trường để tối ưu hóa phát âm
  const isLocal = window.location.hostname === 'localhost' || 
                  window.location.hostname === '127.0.0.1' || 
                  window.location.protocol === 'file:';
  const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

  // Lưu trạng thái lỗi/bị chặn của các dịch vụ online trong phiên làm việc
  let _googleFailed = isLocal || isSafari; // Google TTS luôn chặn localhost/CORS hoặc Safari giới hạn gesture
  let _youdaoFailed = isSafari;            // Safari cực kỳ nghiêm ngặt với async audio, nên dùng Web Speech trực tiếp

  // Khởi tải danh sách giọng đọc trước
  if ('speechSynthesis' in window) {
    speechSynthesis.getVoices();
    speechSynthesis.addEventListener('voiceschanged', () => { _voicesLoaded = true; });
  }

  /**
   * Tạo URL Google TTS
   */
  function _googleUrl(text) {
    return `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=en-US&q=${encodeURIComponent(text)}`;
  }

  /**
   * Tạo URL Youdao TTS (US English - type=2)
   */
  function _youdaoUrl(text) {
    return `https://dict.youdao.com/dictvoice?type=2&audio=${encodeURIComponent(text)}`;
  }

  /**
   * Thử phát audio từ URL, trả về Promise<boolean>
   * Tự hủy sau timeout ms nếu không phát được
   */
  function _tryPlay(url, timeout = 1200) {
    return new Promise(resolve => {
      const audio = new Audio();
      let resolved = false;

      const cleanup = () => {
        try {
          audio.removeAttribute('src');
          audio.load();
        } catch (e) {
          console.error("Cleanup error:", e);
        }
      };

      const done = (val) => {
        if (resolved) return;
        resolved = true;
        clearTimeout(timer);
        if (!val) {
          cleanup();
        }
        resolve(val);
      };

      const timer = setTimeout(() => done(false), timeout);

      audio.addEventListener('playing', () => {
        done(true);
      });
      audio.addEventListener('ended', () => {
        cleanup();
      });
      audio.addEventListener('error', () => {
        done(false);
      });

      audio.src = url;
      audio.play().catch(() => done(false));
    });
  }

  /**
   * Lấy giọng đọc tiếng Anh tốt nhất từ Web Speech API
   */
  function _getBestVoice() {
    if (!('speechSynthesis' in window)) return null;
    const voices = speechSynthesis.getVoices();
    if (!voices.length) return null;

    // Ưu tiên giọng nam/nữ nổi tiếng của hệ thống
    const preferredVoices = [
      'Google UK English Male',
      'Google US English',
      'Microsoft David Desktop - English (United States)',
      'Alex',
      'Samantha',
      'Daniel',
      'Karen'
    ];

    for (const name of preferredVoices) {
      const v = voices.find(v => v.name === name);
      if (v) return v;
    }

    const maleByName = voices.find(v => /male/i.test(v.name));
    if (maleByName) return maleByName;

    // Nếu không tìm giọng cụ thể, chọn giọng en-US trước
    return (
      voices.find(v => v.lang === 'en-US' && !v.localService) ||
      voices.find(v => v.lang === 'en-US') ||
      voices.find(v => v.lang === 'en-GB') ||
      voices.find(v => v.lang.startsWith('en')) ||
      null
    );
  }

  /**
   * Phát âm bằng Web Speech API (fallback/default)
   */
  function _webSpeech(text) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();

    const speak = () => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = 0.85;
      u.pitch = 0.8;
      u.volume = 1.0;
      const voice = _getBestVoice();
      if (voice) u.voice = voice;
      speechSynthesis.speak(u);
    };

    // Nếu giọng chưa tải xong, chờ thêm chút rồi thử lại
    if (speechSynthesis.getVoices().length === 0) {
      setTimeout(speak, 100);
    } else {
      speak();
    }
  }

  /**
   * Hàm phát âm chính - gọi từ bất cứ đâu trong ứng dụng
   * @param {string} text - Từ/cụm từ tiếng Anh cần đọc
   * @param {string} [storedAudioUrl] - URL audio đã lưu trong DB (nếu có)
   */
  async function speak(text, storedAudioUrl = '') {
    if (!text) return;
    const word = text.trim();

    // Nếu các dịch vụ online đã lỗi hoặc trình duyệt yêu cầu tương tác đồng bộ (như Safari)
    const mustUseWebSpeech = _googleFailed && _youdaoFailed;

    // 1. Thử audio đã lưu trong DB (nếu là link ngoài chất lượng cao, không phải tự động sinh)
    if (!mustUseWebSpeech && storedAudioUrl && storedAudioUrl.trim() &&
        !storedAudioUrl.includes('youdao.com') &&
        !storedAudioUrl.includes('translate.google')) {
      const ok = await _tryPlay(storedAudioUrl.trim(), 1500);
      if (ok) return;
    }

    // Nếu bắt buộc dùng Web Speech API, gọi đồng bộ luôn để giữ User Gesture Context
    if (mustUseWebSpeech) {
      _webSpeech(word);
      return;
    }

    // 2. Thử Google TTS nếu chưa từng thất bại trong phiên
    if (!_googleFailed) {
      const googleOk = await _tryPlay(_googleUrl(word), 1000);
      if (googleOk) return;
      _googleFailed = true;
      console.warn("Google TTS failed/blocked on this environment. Falling back...");
    }

    // 3. Thử Youdao TTS nếu chưa từng thất bại trong phiên
    if (!_youdaoFailed) {
      const youdaoOk = await _tryPlay(_youdaoUrl(word), 1000);
      if (youdaoOk) return;
      _youdaoFailed = true;
      console.warn("Youdao TTS failed/blocked on this environment. Falling back to Web Speech...");
    }

    // 4. Fallback cuối cùng: Web Speech API
    _webSpeech(word);
  }

  return { speak };
})();
