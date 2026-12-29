{
  const $ = id => document.getElementById(id);

  // A small groovebox: 16 steps, or the first 8 on a phone
  const NAMES = ['Pads', 'Bells', 'Lead', 'Bass', 'Hat', 'Clap', 'Kick'];
  const START = [
    'x.......x.......',
    'x..x..x...x.....',
    '....x.x.....x..x',
    'x..x..x.x..x..x.',
    '..x...x...x...xx',
    '....x.......x...',
    'x...x...x...x...',
  ];

  // The pattern repeats while the chords move underneath, one every 16 steps. Notes are MIDI numbers.
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]]; // Am F C G
  const ROOTS = [33, 29, 36, 31];
  const TUNE = [0, 2, 4, 3, 5, 1, 4, 2, 0, 3, 6, 5, 4, 7, 2, 1];
  const SCALE = [69, 72, 74, 76, 79, 81, 84, 86]; // A minor pentatonic
  const hz = note => 440 * 2 ** ((note - 69) / 12);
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
    if (value && !playing) { wake(); PLAY[r](ctx.currentTime, c, 0) }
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
  let ctx, out, echo, room, noise;
  const wake = () => {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      const limit = ctx.createDynamicsCompressor();
      out.connect(limit).connect(ctx.destination);

      noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      // Echo: three steps long, a little quieter each time
      echo = ctx.createDelay();
      echo.delayTime.value = STEP * 3;
      const back = ctx.createGain();
      back.gain.value = .32;
      echo.connect(back).connect(echo);
      back.connect(out);

      // Room: two seconds of fading noise
      room = ctx.createConvolver();
      const tail = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate);
      for (const side of [0, 1]) {
        const d = tail.getChannelData(side);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
      }
      room.buffer = tail;
      const wet = ctx.createGain();
      wet.gain.value = .5;
      room.connect(wet).connect(out);
    }
    if (ctx.state !== 'running') ctx.resume();
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setTargetAtTime(.8, ctx.currentTime, .005);
  };

  const osc = (type, freq, detune = 0) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    return o;
  };
  const hiss = () => { const s = ctx.createBufferSource(); s.buffer = noise; return s };
  const filter = (type, freq, q = 1) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  };
  // Plays sources through an optional filter. The level rises over `attack`, then fades out by `length`.
  const voice = (sources, t, { level, length, attack = 0, through, sends = [] }) => {
    const g = ctx.createGain();
    if (attack) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + attack);
      g.gain.setValueAtTime(level, t + length * .6);
      g.gain.linearRampToValueAtTime(0, t + length);
    } else {
      g.gain.setValueAtTime(level, t);
      g.gain.exponentialRampToValueAtTime(.001, t + length);
    }
    if (through) through.connect(g);
    for (const s of sources) {
      s.connect(through || g);
      s.start(t);
      s.stop(t + length);
    }
    for (const to of [out, ...sends]) g.connect(to);
  };

  const PLAY = [
    (t, c, bar) => { // Pads: the whole chord, slightly out of tune with itself, opening up slowly
      const f = filter('lowpass', 500);
      f.frequency.setValueAtTime(500, t);
      f.frequency.linearRampToValueAtTime(1500, t + STEP * 5);
      voice(CHORDS[bar].flatMap(n => [osc('sawtooth', hz(n), -7), osc('sawtooth', hz(n), 7)]), t,
        { level: .05, length: STEP * 9, attack: .18, through: f, sends: [room] });
    },
    (t, c, bar) => { // Bells: one sine wave bending another
      const f = hz(CHORDS[bar][TUNE[c] % 3] + (c % 8 < 4 ? 24 : 12));
      const bell = osc('sine', f), ring = osc('sine', f * 3.5), depth = ctx.createGain();
      depth.gain.setValueAtTime(f * 1.6, t);
      depth.gain.exponentialRampToValueAtTime(1, t + .5);
      ring.connect(depth).connect(bell.frequency);
      ring.start(t);
      ring.stop(t + 1.3);
      voice([bell], t, { level: .11, length: 1.3, sends: [room, echo] });
    },
    (t, c) => { // Lead
      const f = filter('lowpass', 2600, 4);
      f.frequency.setValueAtTime(2600, t);
      f.frequency.exponentialRampToValueAtTime(700, t + .25);
      const n = hz(SCALE[TUNE[c]]);
      voice([osc('sawtooth', n), osc('square', n, 6)], t, { level: .09, length: .36, through: f, sends: [echo] });
    },
    (t, c, bar) => { // Bass: the root, an octave up on the offbeats
      const n = hz(ROOTS[bar] + (c % 4 === 2 ? 12 : 0));
      const f = filter('lowpass', 900, 3);
      f.frequency.setValueAtTime(900, t);
      f.frequency.exponentialRampToValueAtTime(180, t + .2);
      voice([osc('sawtooth', n), osc('sine', n)], t, { level: .3, length: .32, through: f });
    },
    t => voice([hiss()], t, { level: .18, length: .05, through: filter('highpass', 8000) }), // Hat
    t => voice([hiss()], t, { level: .5, length: .16, through: filter('bandpass', 1700), sends: [room] }), // Clap
    t => { // Kick
      const o = osc('sine', 150);
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(45, t + .11);
      voice([o], t, { level: .8, length: .32 });
    },
  ];

  // Transport: schedule slightly ahead on the audio clock, draw when each step is heard
  let playing = false, count = 0, next = 0, timer, queue = [], lit = -1;
  const light = c => {
    cells.forEach(row => { row[lit]?.classList.remove('now'); row[c]?.classList.add('now') });
    lit = c;
  };
  const tick = () => {
    while (next < ctx.currentTime + .1) {
      const c = count % steps, bar = Math.floor(count / 16) % 4;
      on.forEach((row, r) => row[c] && PLAY[r](next, c, bar));
      queue.push([next, c]);
      next += STEP;
      count++;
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
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setTargetAtTime(0, ctx.currentTime, .06); // let long notes fade
    light(-1);
    $('play').textContent = 'Play';
  };
  const play = () => {
    wake();
    playing = true;
    count = 0;
    next = ctx.currentTime + .06;
    $('play').textContent = 'Stop';
    tick();
    draw();
  };
  $('play').onclick = () => playing ? stop() : play();
  $('clear').onclick = () => { on = on.map(row => row.map(() => false)); paintAll() };
  $('shuffle').onclick = () => {
    const odds = [
      c => c % 8 === 0 ? .9 : .03,
      () => .22,
      () => .26,
      c => c % 4 === 0 ? .6 : .32,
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
