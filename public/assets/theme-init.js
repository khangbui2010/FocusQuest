(function () {
  try {
    var raw = window.localStorage.getItem('fq_theme_mode');
    var mode = raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system';
    var prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;
    var resolved = mode === 'dark' || (mode === 'system' && prefersDark) ? 'dark' : 'light';
    var root = document.documentElement;
    if (root) {
      if (resolved === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
      root.setAttribute('data-theme-mode', mode);
      root.setAttribute('data-resolved-theme', resolved);
      root.style.colorScheme = resolved;
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolved === 'dark' ? '#0f172a' : '#f8fafc');
    }
  } catch (_err) {
    // Ignore storage/media query errors during early boot
  }
})();
