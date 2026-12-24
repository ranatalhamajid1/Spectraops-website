// Runs before the page is drawn, so the wrong theme never flashes.
try {
  var saved = localStorage.getItem('theme');
  if (saved === 'dark' || saved === 'light') document.documentElement.dataset.theme = saved;
} catch (e) { /* Storage is blocked: the system setting applies. */ }
