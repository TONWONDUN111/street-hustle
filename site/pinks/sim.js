// PINKS physics — 1:1 port of Unity Core/CarCatalog.cs + Core/DragSim.cs. Keep in sync (server anti-cheat floors depend on it).
export const Slots = {
  All: ['engine', 'turbo', 'nitrous', 'transmission', 'tires', 'weight'],
  Max: 3,
  Prices: { engine: [2500, 5000, 9000], turbo: [3000, 6000, 11000], nitrous: [1500, 3000, 5000],
            transmission: [2000, 4000, 7000], tires: [1200, 2500, 4000], weight: [1500, 3500, 6000] },
  label(slot, ev) {
    if (ev) { if (slot === 'turbo') return 'Inverter'; if (slot === 'nitrous') return 'Overboost'; if (slot === 'transmission') return 'Gear reduction'; }
    return slot[0].toUpperCase() + slot.slice(1);
  },
};

export const CarIds = ['bolt_s', 'bandit_gt', 'kaze_rs', 'mule_1500', 'brute_ss', 'volt_e1', 'ronin_2jz', 'reaper_srt', 'mamba_v10'];

const STOCK = {
  bolt_s: { name: 'Bolt S', blurb: '1.6 turbo hot hatch · FWD · 6-speed', baseValue: 12000, ev: false, awd: false, fwd: true, front: 0.62,
    mass: 1250, peakT: 330, peakRpm: 4000, idle: 850, redline: 7000, launch: 4000,
    gears: [3.45, 1.95, 1.37, 1.03, 0.83, 0.70], final: 4.06, r: 0.31, cda: 0.62, eff: 0.86, rear: 0.38, cg: 0.18, shift: 0.30, mu: 1.00 },
  mule_1500: { name: 'Mule 1500', blurb: '5.3 V8 pickup · 4x4 · 6-speed auto', baseValue: 26000, ev: false, awd: true,
    mass: 2350, peakT: 600, peakRpm: 4100, idle: 700, redline: 5800, launch: 2500,
    gears: [4.17, 2.34, 1.52, 1.14, 0.86, 0.69], final: 3.42, r: 0.40, cda: 1.20, eff: 0.80, rear: 1, cg: 0, shift: 0.35, mu: 0.95 },
  ronin_2jz: { name: 'Ronin 2J', blurb: '3.0 twin-turbo inline-6 · RWD · 6-speed', baseValue: 40000, ev: false, awd: false,
    mass: 1500, peakT: 640, peakRpm: 4800, idle: 850, redline: 7200, launch: 4500,
    gears: [3.83, 2.36, 1.69, 1.31, 1.00, 0.79], final: 3.27, r: 0.33, cda: 0.64, eff: 0.85, rear: 0.50, cg: 0.20, shift: 0.28, mu: 1.14 },
  reaper_srt: { name: 'Reaper SC', blurb: '6.2 supercharged V8 · RWD · 8-speed', baseValue: 65000, ev: false, awd: false,
    mass: 1990, peakT: 880, peakRpm: 4800, idle: 750, redline: 6500, launch: 3000,
    gears: [4.71, 3.14, 2.10, 1.67, 1.29, 1.00, 0.84, 0.67], final: 2.62, r: 0.36, cda: 0.82, eff: 0.85, rear: 0.45, cg: 0.22, shift: 0.20, mu: 1.38 },
  mamba_v10: { name: 'Mamba V10', blurb: '5.2 V10 mid-engine exotic · RWD · 7-speed', baseValue: 85000, ev: false, awd: false,
    mass: 1470, peakT: 700, peakRpm: 6200, idle: 900, redline: 8600, launch: 5000,
    gears: [3.13, 2.19, 1.63, 1.29, 1.03, 0.84, 0.69], final: 4.30, r: 0.34, cda: 0.66, eff: 0.86, rear: 0.58, cg: 0.18, shift: 0.15, mu: 1.30 },
  bandit_gt: { name: 'Bandit GT', blurb: '5.0 V8 muscle · RWD · 6-speed', baseValue: 18000, ev: false, awd: false,
    mass: 1650, peakT: 560, peakRpm: 4500, idle: 800, redline: 7000, launch: 3500,
    gears: [3.66, 2.43, 1.69, 1.32, 1.00, 0.65], final: 3.55, r: 0.34, cda: 0.78, eff: 0.85, rear: 0.47, cg: 0.20, shift: 0.30, mu: 1.05 },
  kaze_rs: { name: 'Kaze RS', blurb: '2.0 turbo import · AWD · 6-speed', baseValue: 22000, ev: false, awd: true,
    mass: 1480, peakT: 430, peakRpm: 4000, idle: 900, redline: 7800, launch: 4500,
    gears: [3.64, 2.38, 1.76, 1.35, 1.06, 0.84], final: 4.10, r: 0.33, cda: 0.68, eff: 0.82, rear: 1, cg: 0, shift: 0.30, mu: 1.00 },
  brute_ss: { name: 'Brute SS', blurb: '454 big-block · RWD · 4-speed', baseValue: 30000, ev: false, awd: false,
    mass: 1700, peakT: 830, peakRpm: 4000, idle: 750, redline: 6200, launch: 3000,
    gears: [2.52, 1.88, 1.46, 1.00], final: 3.73, r: 0.36, cda: 0.88, eff: 0.85, rear: 0.46, cg: 0.22, shift: 0.35, mu: 1.15 },
  volt_e1: { name: 'Volt E1', blurb: 'Dual-motor EV · AWD · single speed', baseValue: 35000, ev: true, awd: true,
    mass: 2150, peakT: 730, peakRpm: 5500, idle: 0, redline: 16000, launch: 0,
    gears: [9.0], final: 1.0, r: 0.35, cda: 0.60, eff: 0.92, rear: 1, cg: 0, shift: 0, mu: 1.00 },
};

const f = Math.fround; // match C# float math closely

export function stock(id) { const s = STOCK[id]; if (!s) throw new Error('Unknown car ' + id); return { id, ...s, gears: [...s.gears], torqueMult: 1, nosAdd: 0, nosDur: 0 }; }

export function build(id, up = {}) {
  const s = stock(id), L = k => Math.max(0, Math.min(3, up[k] | 0));
  s.torqueMult = f(f(1 + 0.08 * L('engine')) * f(1 + 0.10 * L('turbo')));
  s.nosAdd = f(0.15 * L('nitrous'));
  s.nosDur = L('nitrous') > 0 ? 4 : 0;
  if (s.ev) s.torqueMult = f(s.torqueMult * f(1 + 0.03 * L('transmission')));
  else s.shift = f(s.shift * f(1 - 0.25 * L('transmission')));
  s.mu = f(s.mu + 0.12 * L('tires'));
  s.mass = f(s.mass * f(1 - 0.04 * L('weight')));
  return s;
}

export function torqueAt(s, rpm) {
  let t;
  if (s.ev) t = rpm <= s.peakRpm ? s.peakT : s.peakT * s.peakRpm / rpm;
  else if (rpm <= s.peakRpm) t = s.peakT * (0.70 + 0.30 * Math.min(1, Math.max(0, (rpm - s.idle) / (s.peakRpm - s.idle))));
  else { const x = (rpm - s.peakRpm) / (s.redline - s.peakRpm); t = s.peakT * (1 - 0.35 * x * x); }
  return t * s.torqueMult;
}

export const QUARTER = 402.336, EIGHTH = 201.168, DT = 0.002, AMBER_TO_GREEN = 0.4;
const G = 9.81, RHO = 1.2, CRR = 0.015;

export class DragSim {
  constructor(spec, trackM = QUARTER, startMps = 0) {
    this.spec = spec; this.trackM = trackM; this.startMps = startMps;
    this.launched = false; this.finished = false;
    this.t = 0; this.dist = 0; this.v = startMps; this.rpm = spec.ev ? 0 : spec.idle; this.gear = 0;
    if (startMps > 0) {   // roll race: cruise in the lowest gear that fits under redline
      for (let g = 0; g < spec.gears.length; g++) { this.gear = g; if (this.rpmAt(g) <= spec.redline - 300) break; }
      this.rpm = Math.max(this.rpmAt(this.gear), spec.ev ? 0 : spec.idle);
    }
    this.throttle = 1; this.et = 0; this.trap = 0; this._shift = 0; this._nos = 0; this._nosUsed = false; this._a = 0; this._acc = 0;
  }
  get mph() { return this.v * 2.23694; }
  rpmAt(g) { const s = this.spec; return this.v / s.r * s.gears[g] * s.final * 60 / (2 * Math.PI); }
  get shifting() { return this._shift > 0; }
  get nosActive() { return this._nos > 0; }
  get nosAvailable() { return !this._nosUsed && this.spec.nosDur > 0; }
  get atLimiter() { return !this.spec.ev && this.rpm >= this.spec.redline - 1; }
  launch() { this.launched = true; }
  shiftUp() {
    if (!this.launched || this.finished || this.spec.ev || this.shifting || this.gear >= this.spec.gears.length - 1) return false;
    this.gear++; this._shift = this.spec.shift; return true;
  }
  fireNos() { if (!this.launched || this.finished || !this.nosAvailable) return false; this._nosUsed = true; this._nos = this.spec.nosDur; return true; }
  advance(dt) { this._acc += dt; while (this._acc >= DT && !this.finished) { this._acc -= DT; this.step(); } }
  step() {
    if (!this.launched || this.finished) return;
    const s = this.spec, ratio = s.gears[this.gear] * s.final;
    const rpmFromSpeed = this.v / s.r * ratio * 60 / (2 * Math.PI);
    const floorRpm = s.ev ? 0 : (this.gear === 0 ? s.launch : s.idle);
    this.rpm = Math.max(rpmFromSpeed, floorRpm);
    let drive = 0;
    if (!this.shifting && (s.ev || this.rpm < s.redline)) {
      let tq = torqueAt(s, Math.max(this.rpm, 1));
      if (this.nosActive) tq *= 1 + s.nosAdd;
      drive = tq * ratio * s.eff / s.r * this.throttle;  // gas pedal: 1 = floored, 0 = lifted
    }
    const normal = s.awd ? s.mass * G
      : s.fwd ? Math.max(0, s.mass * G * s.front - s.mass * Math.max(0, this._a) * s.cg)
      : s.mass * G * s.rear + s.mass * Math.max(0, this._a) * s.cg;
    this.slip = drive > s.mu * normal;  // visual only (tire smoke)
    drive = Math.min(drive, s.mu * normal);
    const resist = 0.5 * RHO * s.cda * this.v * this.v + (this.v > 0.01 ? CRR * s.mass * G : 0);
    this._a = (drive - resist) / s.mass;
    const prev = this.dist;
    this.v = Math.max(0, this.v + this._a * DT);
    this.dist += this.v * DT;
    this.t += DT;
    if (this._shift > 0) this._shift -= DT;
    if (this._nos > 0) this._nos -= DT;
    if (this.dist >= this.trackM) {
      const over = (this.dist - this.trackM) / Math.max(this.dist - prev, 1e-6);
      this.et = this.t - over * DT; this.trap = this.mph; this.finished = true;
    }
    if (this.t > 60) { this.finished = true; this.et = 60; this.trap = this.mph; }
  }
  autoDrive(shiftRpm, nosAt) {
    if (!this.spec.ev && !this.shifting && this.rpm >= shiftRpm) this.shiftUp();
    if (this.nosAvailable && this.t >= nosAt) this.fireNos();
  }
}

export const ROLL_MPS = 40 / 2.23694;
export function bestET(spec, trackM = QUARTER, startMps = 0) {
  let best = Infinity, bestShift = spec.redline;
  const nosTimes = spec.nosDur > 0 ? [0, 0.5, 1, 1.5, 2, 3, 4, 6] : [0];
  const lo = spec.ev ? spec.redline : Math.max(spec.peakRpm, spec.redline - 2000);
  for (let sh = lo; sh <= spec.redline; sh += 100) {
    for (const nt of nosTimes) {
      const sim = new DragSim(spec, trackM, startMps); sim.launch();
      while (!sim.finished) { sim.autoDrive(sh, nt); sim.step(); }
      if (sim.et < best) { best = sim.et; bestShift = sh; }
    }
    if (spec.ev) break;
  }
  return { et: best, shiftRpm: bestShift };
}
