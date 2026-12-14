// PINKS sound: synthesized engines (pitch follows RPM), turbo spool + blow-off, supercharger whine,
// exhaust pops/crackle, tire screech, EV whine. No audio files needed.
let ctx = null, master = null, noiseBuf = null;
let muted = (() => { try { return localStorage.getItem('pk_mute') === '1'; } catch { return false; } })();

export function audioInit() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : .8;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export const isMuted = () => muted;
export function setMuted(m) {
  muted = m; try { localStorage.setItem('pk_mute', m ? '1' : '0'); } catch {}
  if (master) master.gain.setTargetAtTime(m ? 0 : .8, ctx.currentTime, .05);
}

function noise(loop = true) { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = loop; return n; }
function shaper(k) {
  const ws = ctx.createWaveShaper(), c = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
  ws.curve = c; return ws;
}
const set = (p, v, tc = .03) => p.setTargetAtTime(v, ctx.currentTime, tc);

function carTraits(spec, up) {
  const b = spec.blurb || '';
  const cyl = /V10/.test(b) ? 10 : /V8|big-block/.test(b) ? 8 : /inline-6|V6/.test(b) ? 6 : 4;
  const L = k => Math.max(0, Math.min(3, (up && up[k]) | 0));
  const stockTurbo = /turbo/.test(b) && !/supercharged/.test(b);
  return {
    ev: !!spec.ev, cyl, redline: spec.redline,
    turbo: stockTurbo || L('turbo') > 0 ? Math.max(1, L('turbo') + (stockTurbo ? 1 : 0)) : 0,
    blower: /supercharged/.test(b) ? 1 + L('turbo') * .3 : 0,
    pops: L('engine') + L('turbo') >= 3 || L('turbo') >= 2 || /V10|supercharged|big-block/.test(b) ? (L('engine') + L('turbo') >= 5 ? 2 : 1) : 0,
  };
}

export class EngineSound {
  constructor(spec, up, vol = 1) {
    this.ok = !!ctx; if (!this.ok) return;
    this.tr = carTraits(spec, up); this.boost = 0; this.lastThr = 0; this.lastGear = null; this.dead = false;
    const out = this.out = ctx.createGain(); out.gain.value = 0; out.connect(master); this.vol = vol;
    this.nodes = [];
    if (this.tr.ev) {
      const a = ctx.createOscillator(), b = ctx.createOscillator(); a.type = 'sine'; b.type = 'triangle';
      const g = ctx.createGain(); g.gain.value = .25; a.connect(g); b.connect(g); g.connect(out);
      this.ev = { a, b }; a.start(); b.start(); this.nodes.push(a, b);
    } else {
      const saw = ctx.createOscillator(), sub = ctx.createOscillator(), det = ctx.createOscillator();
      saw.type = 'sawtooth'; sub.type = 'square'; det.type = 'sawtooth';
      const mix = ctx.createGain(), gs = ctx.createGain(), gb = ctx.createGain(), gd = ctx.createGain();
      gs.gain.value = .5; gb.gain.value = this.tr.cyl >= 8 ? .55 : .3; gd.gain.value = .3;
      saw.connect(gs); sub.connect(gb); det.connect(gd); gs.connect(mix); gb.connect(mix); gd.connect(mix);
      // rumble: noise amplitude-modulated, gives a lumpy exhaust note
      const rn = noise(), rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 400;
      const rg = ctx.createGain(); rg.gain.value = this.tr.cyl >= 8 ? .35 : .18; rn.connect(rf); rf.connect(rg); rg.connect(mix);
      const ws = shaper(this.tr.cyl >= 8 ? 3.2 : 2.2), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.4;
      mix.connect(ws); ws.connect(lp); lp.connect(out);
      this.eng = { saw, sub, det, lp }; [saw, sub, det, rn].forEach(n => n.start()); this.nodes.push(saw, sub, det, rn);
      if (this.tr.turbo) {
        const w = ctx.createOscillator(); w.type = 'sine'; const wg = ctx.createGain(); wg.gain.value = 0;
        const hn = noise(), hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 4000; hf.Q.value = 3;
        const hg = ctx.createGain(); hg.gain.value = 0; hn.connect(hf); hf.connect(hg); hg.connect(out); w.connect(wg); wg.connect(out);
        this.turbo = { w, wg, hg }; w.start(); hn.start(); this.nodes.push(w, hn);
      }
      if (this.tr.blower) {
        const s = ctx.createOscillator(); s.type = 'sawtooth'; const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.Q.value = 4;
        const sg = ctx.createGain(); sg.gain.value = 0; s.connect(sf); sf.connect(sg); sg.connect(out);
        this.blower = { s, sf, sg }; s.start(); this.nodes.push(s);
      }
    }
    // tire screech
    const tn = noise(), tf = ctx.createBiquadFilter(); tf.type = 'bandpass'; tf.frequency.value = 1700; tf.Q.value = 7;
    const tg = ctx.createGain(); tg.gain.value = 0; tn.connect(tf); tf.connect(tg); tg.connect(out); tn.start();
    this.tire = tg; this.nodes.push(tn);
    set(out.gain, .55 * vol, .2);
  }
  // s: DragSim, thr: 0..1, extra: { slip }
  update(s, thr) {
    if (!this.ok || this.dead) return null;
    let event = null;
    const rpm = Math.max(s.rpm || 0, this.tr.ev ? 0 : 750), r = rpm / (this.tr.redline || 7000);
    if (this.tr.ev) {
      const v = s.v || 0; set(this.ev.a.frequency, 180 + v * 38); set(this.ev.b.frequency, 360 + v * 76);
      set(this.out.gain, (.18 + .4 * thr * Math.min(1, v / 8 + .3)) * this.vol);
    } else {
      const f = rpm / 60 * this.tr.cyl / 2;
      set(this.eng.saw.frequency, f, .015); set(this.eng.sub.frequency, f / 2, .015); set(this.eng.det.frequency, f * 1.008, .015);
      set(this.eng.lp.frequency, 260 + rpm * .35 + thr * (900 + rpm * .25), .03);
      const limiter = s.atLimiter && thr > 0 ? (Math.random() < .5 ? .25 : 1) : 1;
      set(this.out.gain, (.22 + .5 * thr * (.5 + .5 * r)) * this.vol * limiter, .02);
      if (this.turbo) {
        const target = s.shifting ? 0 : thr * Math.min(1, r * 1.2);
        this.boost += (target - this.boost) * (target > this.boost ? .04 : .2);
        set(this.turbo.w.frequency, 1800 + 5200 * this.boost);
        set(this.turbo.wg.gain, .05 * this.boost * (.7 + .3 * this.tr.turbo));
        set(this.turbo.hg.gain, .05 * this.boost * this.tr.turbo);
      }
      if (this.blower) { set(this.blower.s.frequency, rpm * .9); set(this.blower.sf.frequency, rpm * .9); set(this.blower.sg.gain, .07 * thr * r * this.tr.blower); }
      // shift or lift-off: blow-off hiss + crackles
      const shifted = this.lastGear !== null && s.gear !== this.lastGear, lifted = this.lastThr > .5 && thr < .5 && rpm > 2500;
      if (shifted || lifted) {
        if (this.turbo && this.boost > .25) this.bov(this.boost);
        if (this.tr.pops && (lifted || r > .7)) { this.crackle(this.tr.pops); event = 'pop'; }
        if (this.turbo) this.boost *= .2;
      }
      this.lastGear = s.gear;
    }
    set(this.tire.gain, s.slip && s.launched && !s.finished ? .22 * this.vol : 0, .05);
    this.lastThr = thr;
    return event;
  }
  bov(amt) {
    const n = noise(false), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = .9;
    const g = ctx.createGain(), t = ctx.currentTime; g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(.45 * amt * this.vol, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .45);
    f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(1400, t + .45);
    n.connect(f); f.connect(g); g.connect(master); n.start(t, Math.random()); n.stop(t + .5);
  }
  crackle(level) {
    const t0 = ctx.currentTime, count = 3 + Math.floor(Math.random() * 3) + level * 2;
    for (let i = 0; i < count; i++) {
      const t = t0 + .03 + Math.random() * (.25 + .15 * level), n = noise(false), f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 900 + Math.random() * 1600;
      const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime((.5 + Math.random() * .5) * this.vol, t + .004); g.gain.exponentialRampToValueAtTime(.001, t + .06 + Math.random() * .05);
      n.connect(f); f.connect(g); g.connect(master); n.start(t, Math.random() * 1.5); n.stop(t + .15);
    }
    // one low "bang"
    const o = ctx.createOscillator(), og = ctx.createGain(), t = t0 + .02; o.type = 'sine';
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + .12);
    og.gain.setValueAtTime(.0001, t); og.gain.exponentialRampToValueAtTime(.6 * this.vol, t + .005); og.gain.exponentialRampToValueAtTime(.001, t + .15);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + .2);
  }
  stop() {
    if (!this.ok || this.dead) return; this.dead = true;
    set(this.out.gain, 0, .08); const nodes = this.nodes;
    setTimeout(() => { nodes.forEach(n => { try { n.stop(); } catch {} }); this.out.disconnect(); }, 500);
  }
}

export const audioCtx = () => (ctx ? { ctx, master, noiseBuf } : null);
