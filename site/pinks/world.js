// PINKS visuals: night drag strip, procedural car bodies, tire smoke, bloom.
import * as THREE from 'three';
import { EffectComposer } from './jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from './jsm/environments/RoomEnvironment.js';
import { Reflector } from './jsm/objects/Reflector.js';
import { EIGHTH, QUARTER } from './sim.js';

const LOW = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || innerWidth < 700;

export const canvas = document.getElementById('gl');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = .95;

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05060b);
scene.fog = new THREE.FogExp2(0x05060b, 0.0065);
export const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

scene.add(new THREE.HemisphereLight(0x8fa6ff, 0x1a1712, 0.55));
const moon = new THREE.DirectionalLight(0xbfd0ff, 0.9); moon.position.set(-30, 50, -20); scene.add(moon);

// ---------- textures (generated, no downloads)
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const asphalt = canvasTex(LOW ? 256 : 512, LOW ? 256 : 512, (g, w, h) => {
  g.fillStyle = '#25262a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w * h / 7; i++) { const v = 22 + Math.random() * 44 | 0; g.fillStyle = `rgb(${v},${v},${v + 3})`; g.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4); }
  for (let i = 0; i < w * h / 400; i++) { g.fillStyle = `rgba(210,215,230,${.25 + Math.random() * .4})`; g.fillRect(Math.random() * w, Math.random() * h, 1, 1); } // stone sparkle
  g.strokeStyle = 'rgba(8,8,10,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, h * .5); g.lineTo(w, h * .5 + 3); g.stroke(); // seam
}, [4, 160]);
const asphaltRough = canvasTex(128, 128, (g, w, h) => {   // patchy sheen so lights streak across the track
  g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { const r = 8 + Math.random() * 26, x = Math.random() * w, y = Math.random() * h, gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(150,150,150,.7)'); gr.addColorStop(1, 'rgba(150,150,150,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
}, [4, 160]);
const rubber = canvasTex(64, 512, (g, w, h) => {   // dark rubbered-in launch groove, fading out down track
  const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, 'rgba(0,0,0,.95)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(w * .18, 0, w * .2, h); g.fillRect(w * .62, 0, w * .2, h);
});

const BEAM_GEO = new THREE.ConeGeometry(1.1, 6, 20, 1, true);
BEAM_GEO.translate(0, 0, 0);
const BEAM_MAT = new THREE.MeshBasicMaterial({ color: 0xfff1c8, transparent: true, opacity: .035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .8, metalness: .05, ...o });
const glow = (c, i = 2.4) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: .4 });
const BOX = new THREE.BoxGeometry(1, 1, 1);
function box(parent, s, p, m) { const x = new THREE.Mesh(BOX, m); x.scale.set(...s); x.position.set(...p); parent.add(x); return x; }

// ---------- the strip
const world = new THREE.Group(); scene.add(world);
{
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 640), std(0xffffff, { map: asphalt, roughness: .9 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, 0, 260); world.add(ground);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(14, 70), std(0x3c3e44, { roughness: .8 })); // concrete launch pad
  pad.rotation.x = -Math.PI / 2; pad.position.set(0, .005, 25); world.add(pad);
  for (const lane of [-2.5, 2.5]) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(3, 140), new THREE.MeshBasicMaterial({ map: rubber, transparent: true, depthWrite: false }));
    r.rotation.x = -Math.PI / 2; r.position.set(lane, .01, 68); world.add(r);
  }
  const dirt = new THREE.Mesh(new THREE.PlaneGeometry(400, 900), std(0x0d0e10)); dirt.rotation.x = -Math.PI / 2; dirt.position.set(0, -.02, 260); world.add(dirt);
  // lane lines + finish / eighth markers
  for (const x of [-5.2, 5.2]) box(world, [.12, .01, 600], [x, .012, 260], std(0xeeeeee, { emissive: 0x222222 }));
  box(world, [14, .02, .5], [0, .015, 0], std(0xffffff, { emissive: 0x333333 }));
  box(world, [14, .02, .5], [0, .015, EIGHTH], std(0xffc23d, { emissive: 0x332200 }));
  for (let i = 0; i < 14; i++) box(world, [1, .02, .5], [-6.5 + i, .016, QUARTER], std(i % 2 ? 0x111111 : 0xffffff));
  // center wall w/ alternating pads, outer walls
  box(world, [.35, .85, 620], [0, .425, 260], std(0xb9bcc4, { roughness: .6 }));
  for (let z = 6; z < 560; z += 12) box(world, [.4, .3, 5.8], [0, .95, z], std(z % 24 ? 0xff3d8b : 0x20242f, { roughness: .5 }));
  for (const x of [-7.4, 7.4]) box(world, [.5, 1.1, 620], [x, .55, 260], std(0x5b606b, { roughness: .6 }));
}

// grandstands + instanced crowd
{
  const standMat = std(0x2b2f3a), seatGeo = new THREE.BoxGeometry(.45, .55, .45);
  const crowdCount = LOW ? 900 : 2200, crowd = new THREE.InstancedMesh(seatGeo, std(0xffffff, { roughness: .9 }), crowdCount);
  const m = new THREE.Matrix4(), col = new THREE.Color(); let n = 0;
  const shirts = [0xff3d8b, 0x2fe07a, 0x4cc3ff, 0xffae1a, 0xffffff, 0x222222, 0xd81e2c, 0x7a2cd8];
  for (const side of [-1, 1]) for (let row = 0; row < 7; row++) {
    const x = side * (10 + row * 1.4), y = .6 + row * .9;
    box(world, [1.4, .3, 150], [x, y - .35, 40], standMat);
    for (let z = -32; z < 112 && n < crowdCount; z += .7 + Math.random() * 1.2) {
      if (Math.random() < .35) continue;
      m.makeTranslation(x + (Math.random() - .5) * .3, y, z); crowd.setMatrixAt(n, m);
      crowd.setColorAt(n++, col.setHex(shirts[Math.random() * shirts.length | 0]).multiplyScalar(.5 + Math.random() * .5));
    }
  }
  crowd.count = n; world.add(crowd);
}

// light towers (bloom makes the heads glow) + a few real lights
{
  const pole = std(0x50555f, { metalness: .6, roughness: .4 }), head = glow(0xfff1d0);
  for (let z = -10; z < 470; z += 46) for (const s of [-1, 1]) {
    box(world, [.35, 14, .35], [s * 9, 7, z], pole); box(world, [2.4, .6, .8], [s * 8.2, 14, z], head);
  }
  const N = LOW ? 2 : 4;
  for (let i = 0; i < N; i++) { const l = new THREE.PointLight(0xfff0d8, 160, 110, 1.4); l.position.set(i % 2 ? 5 : -5, 13, 20 + i * (420 / N)); world.add(l); }
  const sp = new THREE.SpotLight(0xfff4e6, 70, 50, .55, .6, 1.6); sp.position.set(0, 16, -14); sp.target.position.set(0, 0, 6); world.add(sp, sp.target);
}

// stars
{
  const g = new THREE.BufferGeometry(), p = [];
  for (let i = 0; i < 1200; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * .9 + .05, r = 600; p.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, 250 + Math.sin(a) * Math.cos(e) * r); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbfcaff, size: 1.6, sizeAttenuation: false, fog: false })));
}

// 3D Christmas tree at the start line (lamps mirror the HUD)
const treeLamps = {};
{
  const t = new THREE.Group(); t.position.set(0, 0, 1.2); world.add(t);
  box(t, [.25, 3.2, .25], [0, 1.6, 0], std(0x222222)); box(t, [.9, 2.2, .3], [0, 3.1, 0], std(0x111111));
  const lamp = (name, y, c) => {
    const mats = { off: std(0x1a1a1a, { roughness: .3 }), on: glow(c) };
    const ms = [-.22, .22].map(x => { const m = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), mats.off); m.position.set(x, y, -.18); t.add(m); return m; });
    treeLamps[name] = on => ms.forEach(m => m.material = on ? mats.on : mats.off);
  };
  lamp('a1', 3.9, 0xffae1a); lamp('a2', 3.6, 0xffae1a); lamp('a3', 3.3, 0xffae1a); lamp('g', 2.85, 0x2fe07a); lamp('r', 2.45, 0xff2233);
}
export function setTree({ ambers = false, green = false, red = false }) { treeLamps.a1(ambers); treeLamps.a2(ambers); treeLamps.a3(ambers); treeLamps.g(green); treeLamps.r(red); }

// finish-line gantry with timing board
let boardTex, boardCtx;
{
  const g = new THREE.Group(); g.position.set(0, 0, QUARTER + 6); world.add(g);
  const steel = std(0x40444d, { metalness: .7, roughness: .35 });
  for (const x of [-7.6, 7.6]) box(g, [.5, 9, .5], [x, 4.5, 0], steel);
  box(g, [15.7, .6, .6], [0, 9, 0], steel);
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; boardCtx = c.getContext('2d');
  boardTex = new THREE.CanvasTexture(c); boardTex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshBasicMaterial({ map: boardTex, toneMapped: false }));
  board.position.set(0, 7, -.35); board.rotation.y = Math.PI; g.add(board);
  setBoard(['PINKS', 'DRAG STRIP'], ['¼ MILE', 'NIGHT']);
}
export function setBoard(left, right) {
  const g = boardCtx; g.fillStyle = '#050505'; g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = '#333'; g.lineWidth = 6; g.strokeRect(3, 3, 1018, 250); g.beginPath(); g.moveTo(512, 0); g.lineTo(512, 256); g.stroke();
  g.textAlign = 'center'; g.font = 'bold 92px monospace';
  g.fillStyle = '#ff3b3b'; g.fillText(left[0], 256, 112); g.fillText(right[0], 768, 112);
  g.font = 'bold 56px monospace'; g.fillStyle = '#ffb21a'; g.fillText(left[1], 256, 200); g.fillText(right[1], 768, 200);
  boardTex.needsUpdate = true;
}

// ---------- cars
const PROFILES = {
  bolt_s:    { w: 1.76, body: [[-1.95, .3], [1.95, .3], [2.0, .56], [1.8, .72], [.72, .84], [-1.92, .92], [-1.98, .6]],
               cabin: [[.62, .83], [-.08, 1.36], [-1.6, 1.34], [-1.88, .92]], wheel: .31, wb: 1.25, round: .22 },
  mule_1500: { w: 2.06, body: [[-2.8, .52], [2.8, .52], [2.86, 1.0], [2.62, 1.2], [.95, 1.24], [-2.82, 1.24], [-2.86, .9]],
               cabin: [[.92, 1.22], [.55, 1.9], [-.7, 1.9], [-.8, 1.22]], wheel: .43, wb: 1.78, round: .14, truck: true },
  ronin_2jz: { w: 1.82, body: [[-2.25, .3], [2.25, .3], [2.32, .52], [2.12, .67], [.55, .8], [-2.15, .86], [-2.32, .62]],
               cabin: [[.5, .79], [-.25, 1.22], [-1.15, 1.2], [-2.0, .86]], wheel: .34, wb: 1.33, round: .3 },
  reaper_srt:{ w: 1.98, body: [[-2.5, .36], [2.5, .36], [2.56, .66], [2.42, .86], [.95, .98], [-2.42, 1.0], [-2.56, .8]],
               cabin: [[.78, .97], [.02, 1.38], [-1.05, 1.38], [-2.1, 1.0]], wheel: .37, wb: 1.5, round: .25 },
  mamba_v10: { w: 2.02, body: [[-2.2, .28], [2.25, .28], [2.33, .42], [1.6, .6], [.35, .72], [-2.1, .8], [-2.25, .55]],
               cabin: [[.38, .71], [-.38, 1.1], [-1.15, 1.08], [-1.95, .79]], wheel: .35, wb: 1.36, round: .35 },
  bandit_gt: { w: 1.9, body: [[-2.35, .34], [2.33, .34], [2.4, .6], [2.25, .78], [.9, .9], [-2.2, .95], [-2.4, .78]],
               cabin: [[.8, .88], [.05, 1.34], [-.95, 1.34], [-2.05, .93]], wheel: .36, wb: 1.42, track: .82 },
  kaze_rs:   { w: 1.8, body: [[-2.2, .3], [2.18, .3], [2.25, .52], [2.05, .7], [.8, .78], [-2.05, .84], [-2.22, .62]],
               cabin: [[.72, .78], [.02, 1.26], [-1.25, 1.26], [-1.95, .83]], wheel: .34, wb: 1.33, track: .78 },
  brute_ss:  { w: 2.0, body: [[-2.5, .38], [2.48, .38], [2.52, .92], [1.1, 1.0], [-2.45, 1.0], [-2.52, .85]],
               cabin: [[.65, .98], [.12, 1.46], [-1.15, 1.46], [-1.55, .98]], wheel: .38, wb: 1.55, track: .86 },
  volt_e1:   { w: 1.95, body: [[-2.4, .32], [2.38, .32], [2.45, .54], [2.2, .7], [.95, .84], [-2.25, .9], [-2.45, .62]],
               cabin: [[1.05, .82], [.1, 1.34], [-1.55, 1.3], [-2.3, .88]], wheel: .36, wb: 1.5, track: .84 },
};
export const RIMS = [[0xd9dbe6, 'Chrome'], [0x111114, 'Black'], [0xd9ad33, 'Gold'], [0x52575e, 'Gunmetal'], [0xf2f2f2, 'White'], [0xcc1419, 'Red']];

function roundedShape(pts, rad) {
  const s = new THREE.Shape(), n = pts.length;
  for (let i = 0; i < n; i++) {
    const [px, py] = pts[i], [ax, ay] = pts[(i - 1 + n) % n], [bx, by] = pts[(i + 1) % n];
    const da = Math.hypot(ax - px, ay - py), db = Math.hypot(bx - px, by - py), r = Math.min(rad, da / 2.2, db / 2.2);
    const x1 = px + (ax - px) / da * r, y1 = py + (ay - py) / da * r, x2 = px + (bx - px) / db * r, y2 = py + (by - py) / db * r;
    if (i === 0) s.moveTo(x1, y1); else s.lineTo(x1, y1);
    s.quadraticCurveTo(px, py, x2, y2);
  }
  s.closePath(); return s;
}
function extrude(points, depth, mat, bevel = .07, round = 0) {
  const s = round ? roundedShape(points, round) : new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 10 });
  g.translate(0, 0, -depth / 2); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.rotation.y = -Math.PI / 2; return m;   // local +x (front) -> world +z
}
const tireGeo = new THREE.CylinderGeometry(1, 1, 1, 28); tireGeo.rotateZ(Math.PI / 2);
const rimGeo = new THREE.CylinderGeometry(1, 1, 1, 24); rimGeo.rotateZ(Math.PI / 2);
const tireMat = std(0x0b0b0c, { roughness: .95 }), glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0a0d14, roughness: .05, metalness: .2, clearcoat: 1 });
const chrome = std(0xd8dbe2, { metalness: 1, roughness: .18 }), blackTrim = std(0x0c0c0e, { roughness: .5 });
const shadowMat = new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 10, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(.6, 'rgba(0,0,0,.45)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); }), transparent: true, depthWrite: false, toneMapped: false });

export const RIM_STYLES = ['5-Spoke', 'Mesh', 'Dish', 'Split 6', 'Drag'];
export const STRIPES = ['None', 'Racing', 'Side', 'Center'];

function decalTexture(draw, w = 512, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function textTex(text, color) {
  return decalTexture((g, w, h) => {
    g.clearRect(0, 0, w, h); let size = 96; g.font = `italic 900 ${size}px system-ui, sans-serif`;
    while (g.measureText(text).width > w - 24 && size > 30) { size -= 4; g.font = `italic 900 ${size}px system-ui, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = Math.max(4, size / 10); g.strokeStyle = 'rgba(0,0,0,.85)';
    g.strokeText(text, w / 2, h / 2 + 4); g.fillStyle = color; g.fillText(text, w / 2, h / 2 + 4);
  });
}
function numberTex(n, color) {
  return decalTexture((g, w, h) => {
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w / 2, h / 2, h / 2 - 4, 0, Math.PI * 2); g.fill();
    g.lineWidth = 8; g.strokeStyle = '#111'; g.stroke();
    g.fillStyle = color === '#FFFFFF' || color === '#F2F2F2' ? '#111' : color; g.font = '900 120px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), w / 2, h / 2 + 8);
  }, 256, 256);
}
const decalMat = t => new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .35, metalness: .1, polygonOffset: true, polygonOffsetFactor: -4 });

export class CarView {
  constructor(lane, target = scene) { this.lane = lane; this.root = new THREE.Group(); target.add(this.root); this.spin = 0; this.ft = 0; this.wheels = []; }
  setup(defId, up, paint, rims, isEV, style = {}) {
    this.root.clear(); this.wheels = [];
    const P = PROFILES[defId] || PROFILES.bandit_gt, L = k => up?.[k] | 0, st = style || {};
    const paintMat = new THREE.MeshPhysicalMaterial({ color: paint, metalness: .35, roughness: .38, clearcoat: 1, clearcoatRoughness: .1 });
    const roofMat = st.roof_color ? new THREE.MeshPhysicalMaterial({ color: st.roof_color, metalness: .3, roughness: .4, clearcoat: 1 }) : paintMat;
    const bodyW = P.w - .14;
    const RD = P.round ?? .25;
    this.root.add(extrude(P.body, bodyW, paintMat, .07, RD));
    // greenhouse: glass all round, painted roof cap + pillars
    const cab = P.cabin, roofY = Math.max(...cab.map(p => p[1])), roofFront = cab[1][0], roofBack = cab[2][0];
    this.root.add(extrude(cab, bodyW * .84, glassMat, .055, RD * .5));
    box(this.root, [bodyW * .84 + .1, .05, roofFront - roofBack + .08], [0, roofY + .05, (roofFront + roofBack) / 2], roofMat);
    for (const s of [-1, 1]) {   // B-pillars
      box(this.root, [.04, roofY - cab[0][1], .12], [s * (bodyW * .42 + .055), (roofY + cab[0][1]) / 2 + .02, (cab[0][0] + cab[3][0]) / 2 + .15], roofMat);
    }
    const len = Math.max(...P.body.map(p => p[0])), tail = Math.min(...P.body.map(p => p[0]));
    const fy = P.body[2][1] - .08, ry = P.body[P.body.length - 1][1] - .04, top = P.body[3][1];
    const midY = (P.body[0][1] + top) / 2;
    // lights (emissive -> bloom)
    for (const s of [-1, 1]) {
      box(this.root, [.42, .12, .06], [s * (bodyW / 2 - .28), fy, len + .07], glow(0xfff4d6));
      box(this.root, [isEV ? bodyW * .45 : .38, .1, .06], [isEV ? s * bodyW * .23 : s * (bodyW / 2 - .26), ry, tail - .07], glow(0xff1020, .9));
    }
    box(this.root, [bodyW * .5, .16, .05], [0, P.body[0][1] + .14, len + .08], blackTrim);
    // stripes
    const stripeMat = new THREE.MeshPhysicalMaterial({ color: st.stripe_color || '#FFFFFF', roughness: .35, clearcoat: 1 });
    if (st.stripe === 1 || st.stripe === 3) {
      const lanes = st.stripe === 1 ? [[-.2, .2], [.2, .2]] : [[0, .46]];
      for (const [zOff, wdt] of lanes) {
        const m = extrude(P.body, wdt, stripeMat, .076, RD); m.position.x = zOff; this.root.add(m);
        box(this.root, [wdt, .052, roofFront - roofBack + .08], [zOff, roofY + .056, (roofFront + roofBack) / 2], stripeMat);
      }
    }
    if (st.stripe === 2) for (const s of [-1, 1]) box(this.root, [.02, .09, (len - tail) * .82], [s * (bodyW / 2 + .075), midY + .1, (len + tail) / 2], stripeMat);
    // lettering (both doors) + windshield banner + race number
    if (st.text) {
      const t = textTex(st.text, st.text_color || '#FFFFFF');
      for (const s of [-1, 1]) {
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .4), decalMat(t));
        pl.position.set(s * (bodyW / 2 + .078), midY - .02, -.3); pl.rotation.y = s * Math.PI / 2; this.root.add(pl);
      }
      const [p0, p1] = [cab[0], cab[1]], k = .78, nz = p1[1] - p0[1], ny = p0[0] - p1[0], nl = Math.hypot(nz, ny);
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(bodyW * .78, .2), decalMat(textTex(st.text, st.text_color || '#FFFFFF')));
      ban.position.set(0, p0[1] + (p1[1] - p0[1]) * k + .06 * ny / nl, p0[0] + (p1[0] - p0[0]) * k + .06 * nz / nl);
      ban.rotation.x = Math.atan2(-ny, nz); this.root.add(ban);
    }
    if (st.number != null) {
      const t = numberTex(st.number, st.text_color || '#111111');
      for (const s of [-1, 1]) {
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(.62, .62), decalMat(t));
        pl.position.set(s * (bodyW / 2 + .079), midY + .02, P.wb * .52); pl.rotation.y = s * Math.PI / 2; this.root.add(pl);
      }
    }
    // mirrors
    for (const s of [-1, 1]) {
      const mz = cab[0][0] - .1, my = cab[0][1] + .1;
      box(this.root, [.06, .05, .12], [s * (bodyW / 2 + .02), my - .04, mz], roofMat);
      box(this.root, [.16, .12, .2], [s * (bodyW / 2 + .12), my, mz], roofMat);
    }
    // wheel wells (dark arches on the body sides)
    for (const zSide of [1, -1]) for (const s of [-1, 1]) {
      const arch = new THREE.Mesh(new THREE.CircleGeometry(P.wheel * 1.16, 24, 0, Math.PI), blackTrim);
      arch.position.set(s * (bodyW / 2 + .072), P.wheel - .02, zSide * P.wb); arch.rotation.y = s * Math.PI / 2; this.root.add(arch);
    }
    // signature details per car
    if (defId === 'mule_1500') {
      box(this.root, [bodyW * .86, .04, 1.85], [0, P.body[4][1] + .01, tail + 1.0], blackTrim);                      // bed
      box(this.root, [bodyW + .1, .14, .18], [0, P.body[0][1] + .05, len + .1], chrome);                      // bumper
      box(this.root, [bodyW + .1, .14, .18], [0, P.body[0][1] + .05, tail - .1], chrome);
      for (let i = -2; i <= 2; i++) box(this.root, [.12, .06, .08], [i * .25, roofY + .1, cab[1][0] - .1], glow(0xffb84d, 1.4)); // cab lights
    }
    if (defId === 'reaper_srt' && !(L('engine') + L('turbo') >= 3)) box(this.root, [.7, .14, 1.1], [0, top + .1, len - 1.15], blackTrim);
    if (defId === 'ronin_2jz') box(this.root, [bodyW * .9, .08, .22], [0, P.body[P.body.length - 2][1] + .06, tail + .15], paintMat);   // ducktail
    if (defId === 'mamba_v10') {
      for (const s of [-1, 1]) box(this.root, [.04, .22, .7], [s * (bodyW / 2 + .07), .62, -.55], blackTrim);  // side intakes
      box(this.root, [bodyW, .05, .45], [0, P.body[P.body.length - 2][1] + .32, tail + .3], blackTrim);
      for (const s of [-.6, .6]) box(this.root, [.05, .28, .1], [s, P.body[P.body.length - 2][1] + .16, tail + .35], blackTrim);
    }
    // soft contact shadow
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(bodyW + 1.4, (len - tail) + 1.4), shadowMat);
    sh.rotation.x = -Math.PI / 2; sh.position.set(0, .012, (len + tail) / 2); sh.renderOrder = -1; this.root.add(sh);
    // visible upgrades
    if (L('weight') >= 2) box(this.root, [bodyW * .7, .03, 1.2], [0, top + .1, len - .9], std(0x18191c, { roughness: .35, metalness: .3 }));
    if (defId === 'brute_ss' || L('engine') + L('turbo') >= 3) {
      box(this.root, [.62, .26 + .05 * L('turbo'), .95], [0, top + .2, len - 1.2], defId === 'brute_ss' ? chrome : paintMat);
      if (defId === 'brute_ss') box(this.root, [.5, .06, .3], [0, top + .38 + .05 * L('turbo'), len - .85], blackTrim);
    }
    if (defId === 'kaze_rs' || L('tires') >= 3) {
      box(this.root, [bodyW * .95, .05, .4], [0, P.body[P.body.length - 2][1] + .42, tail + .25], blackTrim);
      for (const s of [-.55, .55]) box(this.root, [.05, .38, .12], [s, P.body[P.body.length - 2][1] + .2, tail + .3], blackTrim);
    }
    if (!isEV) for (const s of [-.45, .45]) {
      const ex = new THREE.Mesh(rimGeo, chrome); ex.scale.set(.25, .07, .07); ex.rotation.y = Math.PI / 2; ex.position.set(s, P.body[0][1] + .08, tail - .12); this.root.add(ex);
    }
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(.16, 1.2, 12), new THREE.MeshBasicMaterial({ color: 0x66c8ff, transparent: true, opacity: .85, toneMapped: false }));
    this.flame.rotation.x = -Math.PI / 2; this.flame.position.set(0, P.body[0][1] + .08, tail - .8); this.flame.visible = false; this.root.add(this.flame);
    this.pops = [];   // backfire flames out of each exhaust tip
    if (!isEV) for (const s of [-.45, .45]) {
      const pf = new THREE.Mesh(new THREE.ConeGeometry(.13, .7, 10), new THREE.MeshBasicMaterial({ color: 0xff8a1e, transparent: true, opacity: .95, toneMapped: false }));
      pf.rotation.x = -Math.PI / 2; pf.position.set(s, P.body[0][1] + .08, tail - .45); pf.visible = false; this.root.add(pf); this.pops.push(pf);
    }
    this.popT = 0;
    // wheels
    const rimC = RIMS[Math.max(0, Math.min(5, rims | 0))][0], rimMat = std(rimC, { metalness: .9, roughness: .22 }), rs = st.rim_style | 0;
    for (const front of [true, false]) for (const side of [-1, 1]) {
      const drag = rs === 4, w = front ? (drag ? .16 : .24) : .26 + .06 * L('tires') + (drag ? .08 : 0);
      const r = front && drag ? P.wheel * .92 : P.wheel, wg = new THREE.Group();
      wg.position.set(side * (bodyW / 2 + w / 2 - .02), r, (front ? 1 : -1) * P.wb);
      const tire = new THREE.Mesh(tireGeo, tireMat); tire.scale.set(w, r, r); wg.add(tire);
      buildRim(wg, rs, side, w, r, rimMat);
      this.root.add(wg); this.wheels.push(wg);
    }
    this.set(0, 0);
  }
  set(dist, speed, dt = 0) {
    this.root.position.set(this.lane, 0, dist);
    this.spin += speed / .36 * dt; for (const w of this.wheels) w.rotation.x = this.spin;
  }
  pop() { this.popT = .09 + Math.random() * .08; }
  nos(on, dt) {
    if (!this.flame) return;
    if (this.pops) { this.popT -= dt; const v = this.popT > 0; for (const p of this.pops) { p.visible = v; if (v) { const k = .7 + Math.random() * .7; p.scale.set(k, k, k); p.material.color.setHex(Math.random() < .5 ? 0xff8a1e : 0x6fb6ff); } } }
    this.flame.visible = on;
    if (on) { this.ft += dt * 40; this.flame.scale.set(1, .8 + .35 * Math.abs(Math.sin(this.ft)), 1); }
  }
}

function buildRim(wg, style, side, w, r, mat) {
  const face = side * (w / 2 + .012), barrel = new THREE.Mesh(rimGeo, mat);
  const spoke = (len, thick, a, radial = true) => { const d = radial ? len / 2 + r * .08 : 0, s = box(wg, [.03, len, thick], [face, Math.cos(a) * d, Math.sin(a) * d], mat); s.rotation.x = a; return s; };
  if (style === 2) {        // dish: solid face + lip
    barrel.scale.set(w + .01, r * .68, r * .68); wg.add(barrel);
    const disc = new THREE.Mesh(rimGeo, mat); disc.scale.set(.03, r * .6, r * .6); disc.position.x = face; wg.add(disc);
    const cap = new THREE.Mesh(rimGeo, blackTrim); cap.scale.set(.035, r * .14, r * .14); cap.position.x = face + side * .01; wg.add(cap);
    for (let k = 0; k < 5; k++) { const a = k * Math.PI * 2 / 5, b = box(wg, [.035, .05, .05], [face + side * .01, Math.sin(a) * r * .32, Math.cos(a) * r * .32], blackTrim); }
    return;
  }
  if (style === 4) {        // drag: deep polished lip, skinny spokes
    barrel.scale.set(w + .01, r * .72, r * .72); wg.add(barrel);
    const lip = new THREE.Mesh(rimGeo, chrome); lip.scale.set(.05, r * .74, r * .74); lip.position.x = face; wg.add(lip);
    const hole = new THREE.Mesh(rimGeo, blackTrim); hole.scale.set(.055, r * .6, r * .6); hole.position.x = face; wg.add(hole);
    for (let k = 0; k < 5; k++) spoke(r * .5, .035, k * Math.PI * 2 / 5).position.x = face + side * .02;
    return;
  }
  barrel.scale.set(w + .01, r * .64, r * .64); wg.add(barrel);
  const hole = new THREE.Mesh(rimGeo, blackTrim); hole.scale.set(.02, r * .56, r * .56); hole.position.x = face - side * .005; wg.add(hole);
  if (style === 1) for (let k = 0; k < 10; k++) spoke(r * 1.12, .025, k * Math.PI / 10, false);            // mesh: 10 crossing thin spokes
  else if (style === 3) for (let k = 0; k < 6; k++) for (const d of [-.11, .11]) spoke(r * .48, .03, k * Math.PI / 3 + d); // split 6
  else for (let k = 0; k < 5; k++) spoke(r * .48, .075, k * Math.PI * 2 / 5);                       // 5-spoke
  const cap = new THREE.Mesh(rimGeo, mat); cap.scale.set(.04, r * .16, r * .16); cap.position.x = face + side * .01; wg.add(cap);
}

// ---------- tire smoke (pooled sprites)
const smokeTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(235,235,240,.9)'); r.addColorStop(1, 'rgba(235,235,240,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
const puffs = [];
for (let i = 0; i < (LOW ? 60 : 140); i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 }));
  s.visible = false; scene.add(s); puffs.push({ s, life: 0, max: 1, v: new THREE.Vector3() });
}
let puffIdx = 0;
export function emitSmoke(x, z, amount = 1) {
  for (let i = 0; i < amount; i++) {
    const p = puffs[puffIdx++ % puffs.length];
    p.s.position.set(x + (Math.random() - .5) * 1.4, .35, z + (Math.random() - .5) * .5);
    p.v.set((Math.random() - .5) * 1.5, .6 + Math.random() * .8, -1 - Math.random() * 2);
    p.life = 0; p.max = 1.2 + Math.random() * 1.2; p.s.visible = true;
  }
}
function updateSmoke(dt) {
  for (const p of puffs) {
    if (!p.s.visible) continue;
    p.life += dt; if (p.life > p.max) { p.s.visible = false; continue; }
    const k = p.life / p.max; p.s.position.addScaledVector(p.v, dt);
    p.s.scale.setScalar(.8 + k * 3.5); p.s.material.opacity = .55 * (1 - k);
  }
}

// ---------- showroom (garage display room with turntable)
export const showScene = new THREE.Scene();
showScene.background = new THREE.Color(0x07080d);
showScene.environment = pmrem.fromScene(new RoomEnvironment(), 0.02).texture;
showScene.environmentIntensity = 0.45;
export const turntable = new THREE.Group();
{
  const S = showScene;
  S.add(new THREE.HemisphereLight(0xc8d4ff, 0x15131a, 0.35));
  const key = new THREE.SpotLight(0xffffff, 260, 30, .6, .5, 1.5); key.position.set(4, 11, 5); key.target.position.set(0, 0, 0); S.add(key, key.target);
  const rimL = new THREE.SpotLight(0xff4f9a, 60, 25, .5, .7, 1.5); rimL.position.set(-7, 4, -6); S.add(rimL, rimL.target);
  const rimR = new THREE.SpotLight(0x4cc3ff, 90, 25, .5, .7, 1.5); rimR.position.set(7, 4, -5); S.add(rimR, rimR.target);
  // floor: real mirror on desktop, glossy on phones, tinted by a dark glaze
  if (!LOW) {
    const mirror = new Reflector(new THREE.CircleGeometry(30, 64), { textureWidth: innerWidth / 2, textureHeight: innerHeight / 2, color: 0x777777 });
    mirror.rotation.x = -Math.PI / 2; S.add(mirror);
  }
  const glaze = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: 0x0c0d12, roughness: .25, metalness: .4, transparent: !LOW, opacity: LOW ? 1 : .86 }));
  glaze.rotation.x = -Math.PI / 2; glaze.position.y = .002; S.add(glaze);
  // floor grid lines
  for (let i = -6; i <= 6; i++) { box(S, [.03, .004, 40], [i * 3, .004, 0], std(0x1c2030)); box(S, [40, .004, .03], [0, .004, i * 3], std(0x1c2030)); }
  // curved back wall with light strips
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 12, 64, 1, true, Math.PI * .55, Math.PI * .9), std(0x0e1017, { side: THREE.BackSide, roughness: .9 }));
  wall.position.y = 6; S.add(wall);
  for (let i = 0; i < 9; i++) { const a = Math.PI * .6 + i * (Math.PI * .8 / 8); box(S, [.12, 7, .12], [Math.sin(a) * 15.8, 4.5, Math.cos(a) * 15.8], glow(i % 2 ? 0xff3d8b : 0xdfe6ff, 1.1)); }
  // neon sign
  const sign = canvasTex(1024, 256, (g, cw, ch) => {
    g.clearRect(0, 0, cw, ch); g.font = 'italic 900 190px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ff3d8b'; g.shadowBlur = 40; g.fillStyle = '#ff7ab0'; g.fillText('PINKS', cw / 2, ch / 2 + 8); g.shadowBlur = 0; g.fillStyle = '#ffe3ef'; g.fillText('PINKS', cw / 2, ch / 2 + 8);
  });
  const signM = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.25), new THREE.MeshBasicMaterial({ map: sign, transparent: true, toneMapped: false }));
  signM.position.set(0, 7.2, -15.2); S.add(signM);
  // turntable with LED ring
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 3.8, .16, 64), new THREE.MeshPhysicalMaterial({ color: 0x15171f, metalness: .8, roughness: .25, clearcoat: 1 }));
  plate.position.y = .08; S.add(plate);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.75, .03, 8, 96), glow(0xff3d8b, .8)); ring.rotation.x = Math.PI / 2; ring.position.y = .15; S.add(ring);
  turntable.position.y = .16; S.add(turntable);
}

// ---------- post (bloom)
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), LOW ? .55 : .65, .45, .92);
composer.addPass(bloom); composer.addPass(new OutputPass());

export function resize() {
  renderer.setSize(innerWidth, innerHeight, false); composer.setSize(innerWidth, innerHeight);
  bloom.resolution.set(innerWidth / 2, innerHeight / 2);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------- celebration: fireworks over the finish + confetti rain
const FX = { bursts: [], queue: [], conf: null, confT: 0 };
const sparkTex = canvasTex(64, 64, (g, w, h) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.25, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
const sparkMat = new THREE.PointsMaterial({ map: sparkTex, size: LOW ? 1.4 : 1.1, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
const FW_COLORS = [0xff3d8b, 0xffd23d, 0x3dd6ff, 0x7dff6a, 0xffffff, 0xff7a1e, 0xb26bff];
function burst(x, y, z) {
  const n = LOW ? 90 : 160, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = [];
  const c1 = new THREE.Color(FW_COLORS[Math.random() * FW_COLORS.length | 0]), c2 = new THREE.Color(FW_COLORS[Math.random() * FW_COLORS.length | 0]);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), sp = 9 + Math.random() * 4;
    vel.push(new THREE.Vector3(r * Math.cos(a) * sp, u * sp, r * Math.sin(a) * sp)); pos.set([x, y, z], i * 3);
    const c = i % 2 ? c1 : c2; col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = sparkMat.clone(), p = new THREE.Points(g, m); scene.add(p);
  FX.bursts.push({ p, vel, t: 0 });
}
export function celebrate(x, z) {
  for (let i = 0; i < 7; i++) FX.queue.push({ at: i * .45 + Math.random() * .2, x: (Math.random() - .5) * 24, y: 10 + Math.random() * 6, z: z + 26 + Math.random() * 16 });
  if (!FX.conf) {
    const n = LOW ? 160 : 320, geo = new THREE.PlaneGeometry(.12, .2);
    FX.conf = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), n); FX.conf.frustumCulled = false;
    FX.conf.userData.p = [...Array(n)].map(() => ({ v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() }));
    for (let i = 0; i < n; i++) FX.conf.setColorAt(i, new THREE.Color(FW_COLORS[i % FW_COLORS.length]));
    scene.add(FX.conf);
  }
  FX.conf.userData.p.forEach(q => { q.v.set(x + (Math.random() - .5) * 8, 6 + Math.random() * 7, z + (Math.random() - .5) * 8 + 2); q.w.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); q.fall = 1 + Math.random() * 1.5; q.sway = Math.random() * 6; });
  FX.conf.visible = true; FX.confT = 7; FX.time = 0;
}
export function clearFx() { FX.queue = []; FX.bursts.forEach(b => { scene.remove(b.p); b.p.geometry.dispose(); b.p.material.dispose(); }); FX.bursts = []; if (FX.conf) FX.conf.visible = false; FX.confT = 0; }
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1);
function updateFx(dt) {
  FX.time = (FX.time || 0) + dt;
  FX.queue = FX.queue.filter(f => (FX.time >= f.at ? (burst(f.x, f.y, f.z), false) : true));
  FX.bursts = FX.bursts.filter(b => {
    b.t += dt; const a = b.p.geometry.attributes.position;
    for (let i = 0; i < b.vel.length; i++) { const v = b.vel[i]; v.multiplyScalar(1 - 1.6 * dt); v.y -= 6 * dt; a.array[i * 3] += v.x * dt; a.array[i * 3 + 1] += v.y * dt; a.array[i * 3 + 2] += v.z * dt; }
    a.needsUpdate = true; b.p.material.opacity = Math.max(0, 1 - b.t / 2.2) * (Math.random() < .15 ? .4 : 1);
    if (b.t > 2.3) { scene.remove(b.p); b.p.geometry.dispose(); b.p.material.dispose(); return false; } return true;
  });
  if (FX.conf && FX.confT > 0) {
    FX.confT -= dt; const P = FX.conf.userData.p;
    P.forEach((q, i) => { q.v.y = Math.max(.02, q.v.y - q.fall * dt); q.v.x += Math.sin(FX.time * 2 + q.sway) * dt * .6;
      q.r.x += q.w.x * dt; q.r.y += q.w.y * dt; q.r.z += q.w.z * dt; _q.setFromEuler(q.r); _m.compose(q.v, _q, _s); FX.conf.setMatrixAt(i, _m); });
    FX.conf.instanceMatrix.needsUpdate = true; if (FX.confT <= 0) FX.conf.visible = false;
  }
}
export function renderFrame(dt, showroom = false) { renderPass.scene = showroom ? showScene : scene; updateSmoke(dt); updateFx(dt); composer.render(dt); }
