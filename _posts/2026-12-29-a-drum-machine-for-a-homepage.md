---
title: A drum machine for a homepage
description: How the grid of dots on the homepage makes sound.
---

The grid on the [homepage](/) is a working drum machine. Four rows, sixteen steps, 112 beats per minute. Each row has its own shape, so a pattern can be read before it is played.

- Small circles are a pluck
- Thin bars are a hi-hat
- Squares are a clap
- Large circles are the kick

## No samples

Every sound is made in the browser. The kick is a sine wave that falls from 150 Hz to 45 Hz in about a tenth of a second. The hat and the clap are the same burst of noise through two different filters. The pluck is a triangle wave.

```js
o.frequency.setValueAtTime(150, t);
o.frequency.exponentialRampToValueAtTime(45, t + .11);
```

## Keeping time

Timers in a browser drift, and at 112 beats per minute a late hi-hat is easy to hear. So the timer never plays anything. It wakes up every 25 milliseconds, looks a tenth of a second ahead, and books the next notes on the audio clock, which does not drift.

> The timer decides what is next. The audio clock decides when.

The grid follows the same clock, so each column lights up when its sound is heard.
