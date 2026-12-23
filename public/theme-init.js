(function () {
  try {
    // Default pengalaman in.torma: gelap/hitam. Pilihan eksplisit 'light' dihormati.
    var theme = localStorage.getItem('intorma-theme');
    var isDark = theme !== 'light';
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    var themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) {
      themeColor.setAttribute('content', isDark ? '#09090b' : '#fafafa');
    }
    if (localStorage.getItem('intorma-comfort') === '1') {
      document.documentElement.setAttribute('data-comfort', '1');
    }
  } catch (e) {}
})();
