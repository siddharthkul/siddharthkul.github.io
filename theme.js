{
  const $ = id => document.getElementById(id);

  // Invert
  const root = document.documentElement;
  const night = matchMedia('(prefers-color-scheme: dark)');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const invert = () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : night.matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try {
      localStorage.setItem('theme', root.dataset.theme);
    } catch {}
  };
  let run = 0;
  $('invert').onclick = e => {
    // A key press has no detail: swap at once, as for reduced motion
    if (!e.detail || calm.matches || !document.startViewTransition) return invert();
    const box = $('invert').getBoundingClientRect();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    root.style.setProperty('--x', `${x}px`);
    root.style.setProperty('--y', `${y}px`);
    root.style.setProperty('--reach', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`);
    root.dataset.inverting = '';
    const id = ++run;
    const swap = document.startViewTransition(invert);
    swap.ready.catch(() => {}); // A second click skips the first animation
    swap.finished.finally(() => {
      if (id === run) delete root.dataset.inverting;
    });
  };

  // Links that leave the site open in a new tab, in articles too
  for (const a of document.querySelectorAll('a')) {
    if (a.protocol.startsWith('http') && a.origin !== location.origin) a.target = '_blank';
  }
}
