{
  const $ = id => document.getElementById(id);

  // A small groovebox: 16 steps, or the first 8 on a phone
  const NAMES = ['Pads', 'Bells', 'Lead', 'Bass', 'Hat', 'Clap', 'Kick'];
  const START = [
    'x...............',
    '......x..x......',
    '...x..x....x..x.',
    '..x...x...x...xx',
    '..x...x...x...x.',
    '....x.......x...',
    'x...x...x...x...',
  ];

  // Everything sits on F and barely moves. Notes are MIDI numbers.
  const ROOT = 29;
  const CHORDS = [
    [53, 60, 63, 67],
    [53, 61, 63, 68],
  ]; // Swaps every two bars
  const LINE = [0, 0, 12, 0, 3, 0, 0, -2, 0, 1, 0, 12, 0, 3, 0, -2]; // Lead, in semitones from the root
  const hz = note => 440 * 2 ** ((note - 69) / 12);
  const STEP = 60 / 130 / 4;
  const SWING = STEP * 0.08; // Every second step lands slightly late

  const grid = $('grid');
  /** @param {Event} e @returns {HTMLElement} */
  const target = e => /** @type {HTMLElement} */ (e.target);
  /** @param {Event} e @returns {HTMLElement | null} */
  const stepAt = e => target(e).closest('.step');
  const small = matchMedia('(max-width: 600px)');
  let steps = 16;
  let on = START.map(row => [...row].map(c => c === 'x'));
  let cells = [];

  const paint = (r, c) => cells[r][c].setAttribute('aria-pressed', String(on[r][c]));
  const paintAll = () => cells.forEach((row, r) => row.forEach((_, c) => paint(r, c)));

  const build = () => {
    steps = small.matches ? 8 : 16;
    grid.style.setProperty('--steps', String(steps));
    grid.replaceChildren();
    cells = NAMES.map((name, r) =>
      Array.from({ length: steps }, (_, c) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'step';
        b.dataset.row = String(r);
        b.dataset.col = String(c);
        b.tabIndex = r || c ? -1 : 0;
        b.setAttribute('aria-label', `${name}, step ${c + 1}`);
        grid.append(b);
        return b;
      }),
    );
    paintAll();
  };

  // New shapes arrive from left to right. Old ones all leave at once.
  let calm;
  const wave = change => {
    clearTimeout(calm);
    cells.forEach(row => row.forEach((cell, c) => cell.style.setProperty('--d', `${(c * 240) / steps}ms`)));
    change();
    calm = setTimeout(() => cells.flat().forEach(cell => cell.style.removeProperty('--d')), 600);
  };

  const set = (cell, value) => {
    const r = +cell.dataset.row,
      c = +cell.dataset.col;
    if (on[r][c] === value) return;
    on[r][c] = value;
    paint(r, c);
    if (value && !playing) {
      wake();
      PLAY[r](ctx.currentTime, c, 0, 0.4);
    }
  };

  // Click to toggle, or drag to draw with a mouse
  let brush = null,
    drawn = false;
  grid.addEventListener('pointerdown', e => {
    const cell = stepAt(e);
    drawn = false;
    if (!cell || e.pointerType !== 'mouse' || e.button) return;
    brush = cell.getAttribute('aria-pressed') !== 'true';
    drawn = true;
    set(cell, brush);
  });
  grid.addEventListener('pointerover', e => {
    const cell = stepAt(e);
    if (brush !== null && cell) set(cell, brush);
  });
  for (const type of ['pointerup', 'pointercancel'])
    addEventListener(type, () => {
      brush = null;
    });
  grid.addEventListener('click', e => {
    const cell = stepAt(e);
    if (cell && !(drawn && e.detail)) set(cell, cell.getAttribute('aria-pressed') !== 'true');
  });
  grid.addEventListener('focusin', e => {
    cells.flat().find(cell => cell.tabIndex === 0).tabIndex = -1;
    target(e).tabIndex = 0;
  });
  grid.addEventListener('keydown', e => {
    const move = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!move) return;
    e.preventDefault();
    cells[+target(e).dataset.row + move[0]]?.[+target(e).dataset.col + move[1]]?.focus();
  });

  // Sound, all synthesised
  let ctx, out, duck, echo, room, noise, drive;
  const wake = () => {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      const limit = ctx.createDynamicsCompressor();
      out.connect(limit).connect(ctx.destination);

      // Everything but the drums goes through here, so the kick can push it down
      duck = ctx.createGain();
      duck.connect(out);

      // Soft clipping for the kick
      drive = ctx.createWaveShaper();
      drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 2.4));
      const trim = ctx.createGain();
      trim.gain.value = 0.62;
      drive.connect(trim).connect(out);

      noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      // Echo: three steps long, a little quieter each time
      echo = ctx.createDelay();
      echo.delayTime.value = STEP * 3;
      const back = ctx.createGain();
      back.gain.value = 0.5;
      const dull = ctx.createBiquadFilter();
      dull.type = 'lowpass';
      dull.frequency.value = 1800;
      echo.connect(dull).connect(back).connect(echo);
      back.connect(duck);

      // Room: three seconds of fading noise
      room = ctx.createConvolver();
      const tail = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
      for (const side of [0, 1]) {
        const d = tail.getChannelData(side);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
      }
      room.buffer = tail;
      const wet = ctx.createGain();
      wet.gain.value = 0.5;
      room.connect(wet).connect(duck);
    }
    if (ctx.state !== 'running') ctx.resume();
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setTargetAtTime(0.8, ctx.currentTime, 0.005);
  };

  const osc = (type, freq, detune = 0) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    return o;
  };
  const hiss = () => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    return s;
  };
  const filter = (type, freq, q = 1) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  };
  // Plays sources through an optional filter. The level rises over `attack`, then fades out by `length`.
  const voice = (sources, t, { level, length, attack = 0, through = null, to = out, sends = [] }) => {
    const g = ctx.createGain();
    if (attack) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + attack);
      g.gain.setValueAtTime(level, t + length * 0.6);
      g.gain.linearRampToValueAtTime(0, t + length);
    } else {
      g.gain.setValueAtTime(level, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + length);
    }
    if (through) through.connect(g);
    for (const s of sources) {
      s.connect(through || g);
      s.start(t);
      s.stop(t + length);
    }
    for (const dest of [to, ...sends]) g.connect(dest);
  };

  // `move` drifts from 0 to 1 and back over eight bars, slowly opening and closing the filters
  const PLAY = [
    (t, c, bar, move) => {
      // Pads: a cold, dark chord that swells and sinks
      const f = filter('lowpass', 180, 2);
      f.frequency.setValueAtTime(180, t);
      f.frequency.linearRampToValueAtTime(450 + move * 700, t + STEP * 7);
      f.frequency.linearRampToValueAtTime(180, t + STEP * 15);
      voice(
        CHORDS[bar >> 1].flatMap(n => [osc('sawtooth', hz(n), -9), osc('sawtooth', hz(n), 9)]),
        t,
        { level: 0.06, length: STEP * 15, attack: STEP * 3, through: f, to: duck, sends: [room] },
      );
    },
    (t, c, bar) => {
      // Bells: struck metal, far away
      const f = hz(ROOT + 48 + (c % 3 === 0 ? 7 : bar === 3 ? 1 : 0));
      const bell = osc('sine', f),
        ring = osc('sine', f * 2.76),
        depth = ctx.createGain();
      depth.gain.setValueAtTime(f * 2.2, t);
      depth.gain.exponentialRampToValueAtTime(1, t + 0.22);
      ring.connect(depth).connect(bell.frequency);
      ring.start(t);
      ring.stop(t + 0.5);
      voice([bell], t, { level: 0.09, length: 0.5, to: duck, sends: [room, echo] });
    },
    (t, c, bar, move) => {
      // Lead: one saw through a sharp filter
      const top = 500 + move * 2200;
      const f = filter('lowpass', top, 13);
      f.frequency.setValueAtTime(top, t);
      f.frequency.exponentialRampToValueAtTime(160, t + 0.16);
      voice([osc('sawtooth', hz(ROOT + 24 + LINE[c]))], t, {
        level: 0.19,
        length: 0.2,
        through: f,
        to: duck,
        sends: [echo],
      });
    },
    (t, c) => {
      // Bass: short and low, between the kicks
      const n = hz(ROOT + (c % 4 === 3 ? 12 : 0));
      const f = filter('lowpass', 420, 4);
      f.frequency.setValueAtTime(420, t);
      f.frequency.exponentialRampToValueAtTime(90, t + 0.14);
      voice([osc('sawtooth', n), osc('sine', n)], t, { level: 0.42, length: 0.2, through: f, to: duck });
    },
    (t, c) => {
      // Hat: open between the kicks, closed elsewhere
      const open = c % 4 === 2;
      voice([hiss()], t, { level: open ? 0.16 : 0.1, length: open ? 0.13 : 0.035, through: filter('highpass', 9000) });
    },
    t => voice([hiss()], t, { level: 0.85, length: 0.11, through: filter('bandpass', 1300, 1.6), sends: [room] }), // Clap
    t => {
      // Kick, which also pushes everything else down for a moment
      const o = osc('sine', 210);
      o.frequency.setValueAtTime(210, t);
      o.frequency.exponentialRampToValueAtTime(hz(ROOT), t + 0.07);
      voice([o], t, { level: 0.9, length: 0.34, to: drive });
      duck.gain.setValueAtTime(0.22, t);
      duck.gain.linearRampToValueAtTime(1, t + STEP * 2.6);
    },
  ];

  // Transport: schedule slightly ahead on the audio clock, draw when each step is heard
  let playing = false,
    count = 0,
    next = 0,
    timer,
    queue = [],
    lit = -1;
  const light = c => {
    cells.forEach(row => {
      row[lit]?.classList.remove('now');
      row[c]?.classList.add('now');
    });
    lit = c;
  };
  const tick = () => {
    while (next < ctx.currentTime + 0.1) {
      const c = count % steps,
        bar = Math.floor(count / 16) % 4;
      const move = 0.5 - 0.5 * Math.cos((count / 128) * 2 * Math.PI);
      const t = next + (c % 2 ? SWING : 0);
      on.forEach((row, r) => row[c] && PLAY[r](t, c, bar, move));
      queue.push([t, c]);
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
    out.gain.setTargetAtTime(0, ctx.currentTime, 0.06); // let long notes fade
    light(-1);
    $('play').textContent = 'Play';
  };
  const play = () => {
    wake();
    playing = true;
    count = 0;
    next = ctx.currentTime + 0.06;
    $('play').textContent = 'Stop';
    tick();
    draw();
  };
  $('play').onclick = () => (playing ? stop() : play());
  $('clear').onclick = () => {
    on = on.map(row => row.map(() => false));
    paintAll();
  };
  $('shuffle').onclick = e => {
    const odds = [
      c => (c === 0 ? 0.9 : 0.02),
      () => 0.11,
      () => 0.3,
      c => [0, 0.1, 0.85, 0.35][c % 4],
      c => (c % 4 === 2 ? 0.95 : 0.12),
      c => (c % 8 === 4 ? 0.8 : 0.03),
      c => (c % 4 === 0 ? 1 : 0.03),
    ];
    on = odds.map(p => Array.from({ length: 16 }, (_, c) => Math.random() < p(c)));
    e.detail ? wave(paintAll) : paintAll(); // Instant from the keyboard
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) stop();
  });
  small.addEventListener('change', () => {
    if (playing) stop();
    build();
  });
  build();

  // The first visit draws the pattern in. Coming back from an article shows it already there.
  let seen = true;
  try {
    seen = sessionStorage.getItem('seen') !== null;
    sessionStorage.setItem('seen', '1');
  } catch {}
  if (!seen) {
    cells.flat().forEach(cell => cell.setAttribute('aria-pressed', false));
    requestAnimationFrame(() => requestAnimationFrame(() => wave(paintAll)));
  }

  // New York Compute: a soft field, dithered to single-colour pixels. It drifts while the pointer is over it.
  const PIXEL = 3; // CSS pixels per dithered pixel
  const BAYER = [
    0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30,
    54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
    61, 29, 53, 21,
  ];
  const canvas = /** @type {HTMLCanvasElement} */ ($('dither'));
  const box = /** @type {HTMLElement} */ (canvas.parentElement);
  const ink = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  let time = 0,
    speed = 0,
    over = false,
    last = 0;
  const drawField = () => {
    const w = canvas.width,
      h = canvas.height;
    if (!w || !h) return;
    const image = ink.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        // Dense at the right edge, or at the bottom on a phone, and gone before it reaches the words
        const along = small.matches ? (y / h - 0.34) / 0.66 : (x / w - 0.4) / 0.6;
        if (along <= 0) continue;
        const px = x / 26 + Math.sin(y / 15 + time * 0.7) * 0.8,
          py = y / 17 + Math.sin(x / 31 - time * 0.5) * 0.9;
        const cloud = Math.sin(px + time) + Math.sin(py - time * 0.6) + Math.sin((px + py) * 0.7 + time * 0.4);
        // Never solid, so the block keeps its edge against the page
        const value = Math.min(0.74, along ** 1.2 * 0.62 + cloud * 0.17 * Math.min(1, along * 2.5));
        if (value > (BAYER[(y % 8) * 8 + (x % 8)] + 0.5) / 64)
          image.data.fill(255, (y * w + x) * 4, (y * w + x) * 4 + 4);
      }
    ink.putImageData(image, 0, 0);
  };
  /** @param {number} now */
  const drift = now => {
    const step = Math.min(0.05, (now - last) / 1000);
    last = now;
    speed += ((over ? 1 : 0) - speed) * Math.min(1, step * 5);
    time += step * speed * 1.4;
    drawField();
    if (over || speed > 0.01) requestAnimationFrame(drift);
    else speed = 0;
  };
  box.onpointerenter = e => {
    if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    over = true;
    if (speed) return; // Still slowing down from last time
    speed = 0.02;
    last = performance.now();
    requestAnimationFrame(drift);
  };
  box.onpointerleave = () => (over = false);
  new ResizeObserver(() => {
    canvas.width = Math.ceil(box.clientWidth / PIXEL);
    canvas.height = Math.ceil(box.clientHeight / PIXEL);
    canvas.style.width = `${canvas.width * PIXEL}px`;
    drawField();
  }).observe(box);
}
