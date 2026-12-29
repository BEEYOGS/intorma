(function () {
  try {
    // intorma-theme: in.torma v2 bersifat dark-only — selalu pasang kelas dark dan obsidian frame.
    document.documentElement.classList.add('dark');
    var themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) {
      themeColor.setAttribute('content', '#080808');
    }
    if (localStorage.getItem('intorma-comfort') === '1') {
      document.documentElement.setAttribute('data-comfort', '1');
    }
  } catch (e) {}
})();
