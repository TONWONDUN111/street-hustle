// Bake Mesh2Motion (UE-mannequin rig, CC0) clips onto Rocketbox Biped avatars (MIT).
// Rest-pose alignment uses a full per-bone basis (bone direction + a twist reference: body forward,
// or the knuckle line for hands/forearms), so wrists and forearms do not candy-wrap.
// Per frame:  tgtWorld = srcWorld * inv(srcRestWorld) * R * tgtRestWorld,  R = Bsrc * inv(Btgt)
import * as THREE from 'three';

// src bone -> [target Biped bone, src child, tgt child, twist kind]
const MAP = {
  pelvis:['Bip01 Pelvis','spine_01','Bip01 Spine','hips'],
  spine_01:['Bip01 Spine','spine_02','Bip01 Spine1','fwd'],
  spine_02:['Bip01 Spine1','spine_03','Bip01 Spine2','fwd'],
  spine_03:['Bip01 Spine2','neck_01','Bip01 Neck','fwd'],
  neck_01:['Bip01 Neck','head','Bip01 Head','fwd'],
  head:['Bip01 Head','neck_01','Bip01 Neck','head'],
  clavicle_l:['Bip01 L Clavicle','upperarm_l','Bip01 L UpperArm','fwd'],
  upperarm_l:['Bip01 L UpperArm','lowerarm_l','Bip01 L Forearm','fwd'],
  lowerarm_l:['Bip01 L Forearm','hand_l','Bip01 L Hand','handL'],
  hand_l:['Bip01 L Hand','middle_01_l','Bip01 L Finger2','handL'],
  clavicle_r:['Bip01 R Clavicle','upperarm_r','Bip01 R UpperArm','fwd'],
  upperarm_r:['Bip01 R UpperArm','lowerarm_r','Bip01 R Forearm','fwd'],
  lowerarm_r:['Bip01 R Forearm','hand_r','Bip01 R Hand','handR'],
  hand_r:['Bip01 R Hand','middle_01_r','Bip01 R Finger2','handR'],
  thigh_l:['Bip01 L Thigh','calf_l','Bip01 L Calf','fwd'],
  calf_l:['Bip01 L Calf','foot_l','Bip01 L Foot','fwd'],
  foot_l:['Bip01 L Foot','ball_l','Bip01 L Toe0','left'],
  thigh_r:['Bip01 R Thigh','calf_r','Bip01 R Calf','fwd'],
  calf_r:['Bip01 R Calf','foot_r','Bip01 R Foot','fwd'],
  foot_r:['Bip01 R Foot','ball_r','Bip01 R Toe0','left'],
};
const KNUCKLE = {L:[['index_01_l','pinky_01_l'],['Bip01 L Finger1','Bip01 L Finger4']],R:[['index_01_r','pinky_01_r'],['Bip01 R Finger1','Bip01 R Finger4']]};
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();

function index(root) { const m = {}; root.traverse(o => { m[norm(o.name)] = o; }); return n => m[norm(n)]; }
function snapshot(root) { const s = []; root.traverse(o => s.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()])); return () => { for (const [o, p, q, sc] of s) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(sc); } root.updateMatrixWorld(true); }; }
const wp = o => o.getWorldPosition(V()), wq = o => o.getWorldQuaternion(Q());

function frames(get, names) {
  // body frame: up = pelvis->spine, left = right thigh -> left thigh
  const [pel, sp, tl, tr] = names.map(get);
  const up = wp(sp).sub(wp(pel)).normalize(), left = wp(tl).sub(wp(tr)); left.addScaledVector(up, -left.dot(up)).normalize();
  return { up, left, fwd: V().crossVectors(left, up).normalize() };
}
function basis(y, ref) {
  y = y.clone().normalize(); const x = ref.clone().addScaledVector(y, -ref.dot(y));
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0).addScaledVector(y, -y.x);
  x.normalize(); const z = V().crossVectors(x, y);
  return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

/** src: loaded clips gltf (scene with mannequin skeleton + animations). Returns bake(tgtScene) */
export function createRetargeter(src) {
  const sRoot = src.scene, sGet = index(sRoot), sReset = snapshot(sRoot);
  return function bake(tRoot, opt = {}) {
    const fps = opt.fps || 30;
    const tGet = index(tRoot), tReset = snapshot(tRoot);
    sReset(); tReset();
    const sF = frames(sGet, ['pelvis', 'spine_01', 'thigh_l', 'thigh_r']);
    const tF = frames(tGet, ['Bip01 Pelvis', 'Bip01 Spine', 'Bip01 L Thigh', 'Bip01 R Thigh']);
    const pairs = [];
    for (const sn in MAP) {
      const [tn, sc, tc, kind] = MAP[sn]; const s = sGet(sn), t = tGet(tn);
      if (!s || !t) { console.warn('retarget: missing', sn, tn); continue; }
      let sy, ty, sr, tr;
      if (kind === 'hips') { sy = sF.up; ty = tF.up; sr = sF.left; tr = tF.left; }
      else {
        if (kind === 'head') { sy = wp(s).sub(wp(sGet(sc))); ty = wp(t).sub(wp(tGet(tc))); } // continue the neck line
        else { sy = wp(sGet(sc)).sub(wp(s)); ty = wp(tGet(tc)).sub(wp(t)); }
        if (kind === 'handL' || kind === 'handR') { const k = KNUCKLE[kind[4]]; sr = wp(sGet(k[0][0])).sub(wp(sGet(k[0][1]))); tr = wp(tGet(k[1][0])).sub(wp(tGet(k[1][1]))); }
        else if (kind === 'left') { sr = sF.left; tr = tF.left; }
        else { sr = sF.fwd; tr = tF.fwd; }
      }
      const R = basis(sy, sr).multiply(basis(ty, tr).invert());
      pairs.push({ s, t, sRestInv: wq(s).invert(), tRestAl: R.multiply(wq(t)) });
    }
    const byT = new Map(pairs.map(p => [p.t, p]));
    // parent-first order of every target node under the root (unmapped ones keep their rest local rotation)
    const order = []; tRoot.traverse(o => order.push(o));
    const rootW = wq(tRoot.parent || tRoot).invert(); // treat tRoot's parent frame as world
    const tRestLocal = new Map(order.map(o => [o, o.quaternion.clone()]));
    const sPel = sGet('pelvis'), tPel = tGet('Bip01 Pelvis');
    const sPel0 = wp(sPel), tPel0 = wp(tPel);
    const k = tPel0.y / sPel0.y; // feet at y=0 in both
    const align = basis(sF.up, sF.left).multiply(basis(tF.up, tF.left).invert()).invert(); // src world -> tgt world
    const tPelParentInv = tPel.parent.matrixWorld.clone().invert();
    const sHand = { L: sGet('hand_l'), R: sGet('hand_r') };

    const out = {};
    for (const clip of src.animations) {
      if (opt.only && !opt.only.includes(clip.name)) continue;
      const n = Math.max(2, Math.round(clip.duration * fps) + 1), times = new Float32Array(n);
      const qv = new Map(pairs.map(p => [p.t, new Float32Array(n * 4)])), pv = new Float32Array(n * 3);
      const meta = { hand: { L: [], R: [] }, pel: [] };
      const tr = clip.tracks.map(k => { const [nm, path] = k.name.split('.'); return { o: sRoot.getObjectByName(nm), path, it: k.createInterpolant() }; }).filter(k => k.o);
      const W = new Map(), q = Q(), d = V();
      for (let i = 0; i < n; i++) {
        const t = Math.min(clip.duration, i / fps); times[i] = t;
        sReset(); for (const k of tr) { const v = k.it.evaluate(t); k.o[k.path].fromArray(v); } sRoot.updateMatrixWorld(true);
        for (const o of order) {
          const pw = o === tRoot ? rootW : (W.get(o.parent) || Q());
          const p = byT.get(o);
          if (p) { const w = wq(p.s).multiply(p.sRestInv).multiply(p.tRestAl); W.set(o, w); q.copy(pw).invert().multiply(w); q.toArray(qv.get(o), i * 4); }
          else W.set(o, pw.clone().multiply(tRestLocal.get(o)));
        }
        d.copy(wp(sPel)).sub(sPel0).applyQuaternion(align).multiplyScalar(k).add(tPel0).applyMatrix4(tPelParentInv); d.toArray(pv, i * 3);
        for (const s of ['L', 'R']) meta.hand[s].push(wp(sHand[s]).sub(wp(sPel).setY(0)).applyQuaternion(align).multiplyScalar(k));
        meta.pel.push(wp(sPel).sub(sPel0).applyQuaternion(align).multiplyScalar(k));
      }
      const tracks = [];
      for (const p of pairs) tracks.push(new THREE.QuaternionKeyframeTrack(p.t.name + '.quaternion', times, qv.get(p.t)));
      tracks.push(new THREE.VectorKeyframeTrack(tPel.name + '.position', times, pv));
      const c = new THREE.AnimationClip(clip.name, clip.duration, tracks); c.userData = meta; out[clip.name] = c;
    }
    sReset(); tReset();
    return out;
  };
}
