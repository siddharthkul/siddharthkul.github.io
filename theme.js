{
  const $ = id => document.getElementById(id);

  // Invert
  const root = document.documentElement;
  const night = matchMedia('(prefers-color-scheme: dark)');
  $('invert').onclick = () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : night.matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme) } catch {}
  };
}
