// PINKS music: a synthesized trap beat (no audio files) + win / lose stingers.
import { audioCtx } from './audio.js';

let A = null, bus = null, timer = null, step = 0, nextT = 0, level = 0, playing = false;
const BPM = 140, STEP = 60 / BPM / 4;              // 16th notes
// Cm – Ab – Eb – Bb, one chord per bar (4-bar loop)
const ROOTS = [36, 32, 39, 34];                     // MIDI notes for the 808
const CHORDS = [[60, 63, 67], [56, 60, 63], [63, 67, 70], [58, 62, 65]];
const KICK = [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0], SNARE = [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0];
const BASS = [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,1,0];
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

function ready() {
  const a = audioCtx(); if (!a) return false;
  if (!A) { A = a; bus = A.ctx.createGain(); bus.gain.value = 0; bus.connect(A.master); }
  return true;
}
function env(g, t, peak, a, d) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
function noiseHit(t, type, f, peak, d, out = bus) {
  const n = A.ctx.createBufferSource(); n.buffer = A.noiseBuf; const fl = A.ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f;
  const g = A.ctx.createGain(); env(g, t, peak, .002, d); n.connect(fl); fl.connect(g); g.connect(out); n.start(t, Math.random()); n.stop(t + d + .05);
}
function tone(t, type, f, peak, a, d, out = bus, f2 = null) {
  const o = A.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
  const g = A.ctx.createGain(); env(g, t, peak, a, d); o.connect(g); g.connect(out); o.start(t); o.stop(t + a + d + .05); return o;
}
function kick(t) { tone(t, 'sine', 150, .9, .003, .35, bus, 42); }
function snare(t) { noiseHit(t, 'bandpass', 1900, .5, .18); tone(t, 'triangle', 220, .25, .002, .08); }
function hat(t, v = .12) { noiseHit(t, 'highpass', 8000, v, .035); }
function bass808(t, m, d) {
  const o = A.ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(hz(m) * 1.06, t); o.frequency.exponentialRampToValueAtTime(hz(m), t + .06);
  const sh = A.ctx.createWaveShaper(), c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(2.2 * x); } sh.curve = c;
  const g = A.ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.55, t + .01); g.gain.setTargetAtTime(.0001, t + d * .6, d * .25);
  o.connect(sh); sh.connect(g); g.connect(bus); o.start(t); o.stop(t + d + .3);
}
function pad(t, notes, d) {
  const lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.connect(bus);
  for (const m of notes) for (const det of [-6, 6]) {
    const o = A.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
    const g = A.ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.022, t + .25); g.gain.setTargetAtTime(.0001, t + d - .3, .15);
    o.connect(g); g.connect(lp); o.start(t); o.stop(t + d + .5);
  }
}
function bell(t, m) { tone(t, 'triangle', hz(m), .07, .004, .35); tone(t, 'sine', hz(m + 12), .03, .004, .25); }

function schedule() {
  while (nextT < A.ctx.currentTime + .12) {
    const s = step % 16, bar = Math.floor(step / 16) % 4, t = nextT;
    if (KICK[s]) kick(t);
    if (SNARE[s]) snare(t);
    if (s % 2 === 0) hat(t, s % 4 === 0 ? .12 : .08);
    if (bar === 3 && s >= 12) hat(t + STEP / 2, .07);           // hat roll into the loop
    if (BASS[s]) bass808(t, ROOTS[bar], STEP * (s === 0 ? 6 : 3));
    if (s === 0) pad(t, CHORDS[bar], STEP * 16);
    if ([0, 3, 6, 10, 12].includes(s)) bell(t, CHORDS[bar][[0, 1, 2, 1, 2][[0, 3, 6, 10, 12].indexOf(s)]] + 12);
    nextT += STEP; step++;
  }
}

// level: 0 = off, .35 = menus, .55 = pre-race hype
export function musicLevel(v, fade = .6) {
  if (!ready()) return; level = v;
  bus.gain.cancelScheduledValues(A.ctx.currentTime); bus.gain.setTargetAtTime(v, A.ctx.currentTime, fade / 3);
  if (v > 0 && !playing) { playing = true; step = 0; nextT = A.ctx.currentTime + .05; timer = setInterval(schedule, 25); }
  if (v === 0 && playing) setTimeout(() => { if (level === 0 && playing) { clearInterval(timer); playing = false; } }, fade * 1000 + 300);
}

// Celebration: air horns + rising brass + crash. Loss: sad trombone.
export function stinger(won) {
  if (!ready()) return;
  const t0 = A.ctx.currentTime + .05, out = A.ctx.createGain(); out.gain.value = .9; out.connect(A.master);
  if (won) {
    for (const [i, len] of [[0, .18], [.24, .18], [.48, .55]]) {
      const t = t0 + i;                                          // air horn: two detuned squares with wobble
      for (const f of [466, 587]) {
        const o = A.ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(f * .94, t); o.frequency.linearRampToValueAtTime(f, t + .05);
        const lf = A.ctx.createOscillator(), lg = A.ctx.createGain(); lf.frequency.value = 7; lg.gain.value = 8; lf.connect(lg); lg.connect(o.frequency);
        const fl = A.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 2600;
        const g = A.ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t + .02); g.gain.setValueAtTime(.16, t + len); g.gain.exponentialRampToValueAtTime(.0001, t + len + .08);
        o.connect(fl); fl.connect(g); g.connect(out); o.start(t); lf.start(t); o.stop(t + len + .1); lf.stop(t + len + .1);
      }
    }
    const t1 = t0 + 1.15;
    [60, 64, 67, 72].forEach((m, i) => tone(t1 + i * .1, 'sawtooth', hz(m), .09, .01, .25, out));
    for (const m of [60, 64, 67, 72, 76]) for (const det of [-8, 8]) {
      const o = A.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
      const fl = A.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(600, t1 + .4); fl.frequency.exponentialRampToValueAtTime(3500, t1 + .7);
      const g = A.ctx.createGain(); g.gain.setValueAtTime(.0001, t1 + .4); g.gain.exponentialRampToValueAtTime(.05, t1 + .45); g.gain.setTargetAtTime(.0001, t1 + 1.6, .3);
      o.connect(fl); fl.connect(g); g.connect(out); o.start(t1 + .4); o.stop(t1 + 3);
    }
    noiseHit(t1 + .4, 'highpass', 5000, .35, 1.6, out); tone(t1 + .4, 'sine', 120, .8, .003, .4, out, 40);
  } else {
    [[62, .35], [61, .35], [60, .35], [59, 1.1]].reduce((t, [m, d]) => {
      const o = A.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz(m - 12), t);
      if (d > 1) { const lf = A.ctx.createOscillator(), lg = A.ctx.createGain(); lf.frequency.value = 5; lg.gain.value = 4; lf.connect(lg); lg.connect(o.frequency); lf.start(t); lf.stop(t + d); }
      const fl = A.ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900;
      const g = A.ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.18, t + .04); g.gain.setValueAtTime(.18, t + d - .08); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(fl); fl.connect(g); g.connect(out); o.start(t); o.stop(t + d + .05); return t + d;
    }, t0);
  }
}
