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

  // Drum machine: 16 steps, or the first 8 on a phone
  const NAMES = ['Pluck', 'Hat', 'Clap', 'Kick'];
  const START = ['x..x..x...x..x..', '..x...x...x...xx', '....x.......x...', 'x...x...x...x...'];
  const NOTES = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33]; // A minor pentatonic
  const TUNE = [0, 2, 4, 3, 5, 1, 4, 2, 0, 3, 6, 5, 4, 7, 2, 1];
  const STEP = 60 / 112 / 4;

  const grid = $('grid');
  const small = matchMedia('(max-width: 600px)');
  let steps = 16;
  let on = START.map(row => [...row].map(c => c === 'x'));
  let cells = [];

  const paint = (r, c) => cells[r][c].setAttribute('aria-pressed', on[r][c]);
  const paintAll = () => cells.forEach((row, r) => row.forEach((_, c) => paint(r, c)));

  const build = () => {
    steps = small.matches ? 8 : 16;
    grid.style.setProperty('--steps', steps);
    grid.replaceChildren();
    cells = NAMES.map((name, r) => Array.from({ length: steps }, (_, c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'step';
      b.dataset.row = r;
      b.dataset.col = c;
      b.tabIndex = r || c ? -1 : 0;
      b.setAttribute('aria-label', `${name}, step ${c + 1}`);
      grid.append(b);
      return b;
    }));
    paintAll();
  };

  const set = (cell, value) => {
    const r = +cell.dataset.row, c = +cell.dataset.col;
    if (on[r][c] === value) return;
    on[r][c] = value;
    paint(r, c);
    if (value && !playing) sound(r, c);
  };

  // Click to toggle, or drag to draw with a mouse
  let brush = null, drawn = false;
  grid.addEventListener('pointerdown', e => {
    const cell = e.target.closest('.step');
    drawn = false;
    if (!cell || e.pointerType !== 'mouse' || e.button) return;
    brush = cell.getAttribute('aria-pressed') !== 'true';
    drawn = true;
    set(cell, brush);
  });
  grid.addEventListener('pointerover', e => {
    const cell = e.target.closest('.step');
    if (brush !== null && cell) set(cell, brush);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { brush = null });
  grid.addEventListener('click', e => {
    const cell = e.target.closest('.step');
    if (cell && !(drawn && e.detail)) set(cell, cell.getAttribute('aria-pressed') !== 'true');
  });
  grid.addEventListener('focusin', e => {
    grid.querySelector('[tabindex="0"]').tabIndex = -1;
    e.target.tabIndex = 0;
  });
  grid.addEventListener('keydown', e => {
    const move = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!move) return;
    e.preventDefault();
    cells[+e.target.dataset.row + move[0]]?.[+e.target.dataset.col + move[1]]?.focus();
  });

  // Sound, all synthesised
  let ctx, out, noise;
  const wake = () => {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createDynamicsCompressor();
      out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state !== 'running') ctx.resume();
  };
  const voice = (src, t, level, length, filter) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(.001, t + length);
    if (filter) {
      const f = ctx.createBiquadFilter();
      [f.type, f.frequency.value] = filter;
      src.connect(f).connect(g);
    } else src.connect(g);
    g.connect(out);
    src.start(t);
    src.stop(t + length);
  };
  const hiss = () => { const s = ctx.createBufferSource(); s.buffer = noise; return s };
  const tone = (type, hz) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; return o };
  const sound = (r, c, t) => {
    wake();
    t ??= ctx.currentTime;
    if (r === 0) voice(tone('triangle', NOTES[TUNE[c]]), t, .3, .4);
    if (r === 1) voice(hiss(), t, .16, .05, ['highpass', 8000]);
    if (r === 2) voice(hiss(), t, .4, .16, ['bandpass', 1700]);
    if (r === 3) {
      const o = tone('sine', 150);
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(45, t + .11);
      voice(o, t, .85, .32);
    }
  };

  // Transport: schedule slightly ahead on the audio clock, draw when each step is heard
  let playing = false, step = 0, next = 0, timer, queue = [], lit = -1;
  const light = c => {
    cells.forEach(row => { row[lit]?.classList.remove('now'); row[c]?.classList.add('now') });
    lit = c;
  };
  const tick = () => {
    while (next < ctx.currentTime + .1) {
      step %= steps;
      on.forEach((row, r) => row[step] && sound(r, step, next));
      queue.push([next, step]);
      next += STEP;
      step++;
    }
    timer = setTimeout(tick, 25);
  };
  const draw = () => {
    if (!playing) return;
    let c = -1;
    while (queue.length && queue[0][0] <= ctx.currentTime) c = queue.shift()[1];
    if (c >= 0) light(c);
    requestAnimationFrame(draw);
  };
  const stop = () => {
    playing = false;
    clearTimeout(timer);
    queue = [];
    light(-1);
    $('play').textContent = 'Play';
  };
  const play = () => {
    wake();
    playing = true;
    step = 0;
    next = ctx.currentTime + .06;
    $('play').textContent = 'Stop';
    tick();
    draw();
  };
  $('play').onclick = () => playing ? stop() : play();
  $('clear').onclick = () => { on = on.map(row => row.map(() => false)); paintAll() };
  $('shuffle').onclick = () => {
    const odds = [
      () => .38,
      c => c % 4 === 2 ? .85 : .2,
      c => c % 8 === 4 ? 1 : .05,
      c => c % 8 === 0 ? 1 : c % 4 === 0 ? .6 : .12,
    ];
    on = odds.map(p => Array.from({ length: 16 }, (_, c) => Math.random() < p(c)));
    paintAll();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop() });
  small.addEventListener('change', () => { if (playing) stop(); build() });
  build();
}
