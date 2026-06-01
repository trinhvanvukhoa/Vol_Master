(() => {
  const includes = document.querySelectorAll('[data-include]');
  for (const el of includes) {
    const name = el.getAttribute('data-include');
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', `/layout/${name}.html`, false); // synchronous
      xhr.send(null);
      if (xhr.status >= 200 && xhr.status < 300) {
        el.innerHTML = xhr.responseText;
      } else {
        el.innerHTML = '';
      }
    } catch (err) {
      console.error('Include load failed', err);
      el.innerHTML = '';
    }
  }

  // Mark active link
  const path = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('[data-include] a[href]').forEach(a => {
    try {
      const href = a.getAttribute('href').split('?')[0].split('/').pop();
      if (href === path) a.classList.add('active');
    } catch {}
  });
})();
