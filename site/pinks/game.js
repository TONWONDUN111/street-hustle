import * as THREE from 'three';
import { canvas, scene, camera, renderFrame, CarView as CarModel, RIMS, RIM_STYLES, STRIPES, setTree, setBoard, emitSmoke, turntable, celebrate, clearFx } from './world.js';
import { musicLevel, stinger } from './music.js';
import { audioInit, EngineSound, isMuted, setMuted } from './audio.js';
import { Slots, CarIds, stock, build, bestET, DragSim, QUARTER, EIGHTH, AMBER_TO_GREEN, ROLL_MPS } from './sim.js';

const QS = new URLSearchParams(location.search), SHG = QS.has('shg');   // Street Hustle Gang boss race mode
const shgPost = r => { try { parent.postMessage({ shgRace: r }, location.origin); } catch {} };
// ---------------------------------------------------------------- backend (live Supabase project, public publishable key)
const SB_URL = 'https://ndgzurnarggbsgsjegva.supabase.co';
const SB_KEY = 'sb_publishable_JIUVBF4m9OEf2xLx4x0EAw_5hDC2zmQ';
const auth = { access: null, refresh: localStorage.getItem('pk_refresh') || '', exp: 0, offset: 0, synced: false };
const parseTs = s => Date.parse(String(s).replace(/(\.\d{3})\d+/, '$1'));
const serverNow = () => (Date.now() + auth.offset) / 1000;

async function send(path, body, useAuth) {
  const t0 = Date.now();
  const r = await fetch(SB_URL + path, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY,
    ...(useAuth ? { Authorization: 'Bearer ' + auth.access } : {}) }, body: JSON.stringify(body || {}) });
  const t1 = Date.now(), text = await r.text();
  let j = null; try { j = text ? JSON.parse(text) : null; } catch { }
  if (!r.ok) throw new Error((j && (j.message || j.msg || j.error_description || j.error)) || ('HTTP ' + r.status));
  if (j && typeof j === 'object' && j.server_now) {
    const off = parseTs(j.server_now) - (t0 + t1) / 2;
    auth.offset = auth.synced ? auth.offset * 0.7 + off * 0.3 : off; auth.synced = true;
  }
  return j;
}
function takeSession(j) {
  auth.access = j.access_token; auth.refresh = j.refresh_token || '';
  auth.exp = Date.now() + ((j.expires_in || 3600) - 60) * 1000;
  localStorage.setItem('pk_refresh', auth.refresh);
}
const Auth = {
  // Racer name + password. A hidden internal email is used under the hood (nothing to confirm).
  loginEmail(name) { name = String(name || '').trim(); return name.includes('@') ? name : name.toLowerCase() + '@racer.pinks.local'; },
  async signUp(name, password) {
    await send('/rest/v1/rpc/pinks_register', { p_username: String(name || '').trim(), p_password: password });
    await Auth.signIn(name, password);
  },
  async signIn(name, password) {
    try { takeSession(await send('/auth/v1/token?grant_type=password', { email: Auth.loginEmail(name), password })); }
    catch (e) { throw new Error(/invalid login/i.test(e.message) ? 'Wrong racer name or password.' : e.message); }
    localStorage.setItem('pk_last_name', String(name).trim());
  },
  async resume() { if (!auth.refresh) return false; try { takeSession(await send('/auth/v1/token?grant_type=refresh_token', { refresh_token: auth.refresh })); return true; } catch { Auth.logout(); return false; } },
  logout() { auth.access = null; auth.refresh = ''; localStorage.removeItem('pk_refresh'); },
};
async function rpc(fn, args) {
  if (!auth.access) throw new Error('Sign in first');
  if (Date.now() > auth.exp) takeSession(await send('/auth/v1/token?grant_type=refresh_token', { refresh_token: auth.refresh }));
  return send('/rest/v1/rpc/' + fn, args || {}, true);
}
const api = {
  profile: () => rpc('my_profile'), garage: () => rpc('my_garage'), garageOf: u => rpc('garage_of', { p_username: u }),
  title: c => rpc('title_of', { p_car: c }), market: () => rpc('market'), offers: () => rpc('my_offers'), races: () => rpc('my_races'),
  buyNew: d => rpc('buy_new_car', { p_def: d }), upgrade: (c, s) => rpc('install_upgrade', { p_car: c, p_slot: s }),
  cosmetics: (c, p, r) => rpc('set_cosmetics', { p_car: c, p_paint: p, p_rims: r }),
  customize: (c, p, r, s) => rpc('customize_car', { p_car: c, p_paint: p, p_rims: r, p_style: s }),
  sellHouse: c => rpc('sell_to_house', { p_car: c }), buyHouse: c => rpc('buy_from_house', { p_car: c }),
  list: (c, a) => rpc('create_listing', { p_car: c, p_asking: a }), unlist: l => rpc('cancel_listing', { p_listing: l }),
  buyNow: l => rpc('buy_listing', { p_listing: l }), offer: (l, a) => rpc('make_offer', { p_listing: l, p_amount: a }),
  withdraw: o => rpc('withdraw_offer', { p_offer: o }), decline: o => rpc('decline_offer', { p_offer: o }), accept: o => rpc('accept_offer', { p_offer: o }),
  challenge: (opp, mine, theirs, pinks, cash, diff, track) => rpc('create_challenge', { p_opponent_username: opp, p_my_car: mine, p_their_car: theirs, p_pinks: pinks, p_cash_bet: cash, p_require_difference: diff, p_track_m: track }),
  terms: s => rpc('challenge_terms', { p_session: s }), acceptRace: s => rpc('accept_challenge', { p_session: s }), declineRace: s => rpc('decline_challenge', { p_session: s }),
  ready: s => rpc('ready_race', { p_session: s }), heartbeat: (s, d) => rpc('heartbeat', { p_session: s, p_dist: d }),
  submit: (s, a, rt, et, trap) => rpc('submit_run', { p_session: s, p_attempt: a, p_reaction_ms: rt, p_et: Math.round(et * 1000) / 1000, p_trap_mph: Math.round(trap * 100) / 100 }),
  leave: s => rpc('leave_race', { p_session: s }), rejoin: s => rpc('rejoin_race', { p_session: s }),
  startAI: (car, track, kind) => rpc('start_ai_race', { p_car: car, p_track: track, p_kind: kind }),
  findStreet: (car, track, kind) => rpc('find_street_race', { p_car: car, p_track: track, p_kind: kind }),
  cancelStreet: () => rpc('cancel_street_search', {}),
  streetPoll: (m, d) => rpc('street_poll', { p_match: m, p_dist: d }),
  streetSubmit: (m, rt, et, trap) => rpc('street_submit', { p_match: m, p_reaction_ms: rt, p_et: Math.round(et * 1000) / 1000, p_trap_mph: Math.round(trap * 100) / 100 }),
  finishAI: (run, rt, et, trap) => rpc('finish_ai_race', { p_run: run, p_reaction_ms: rt, p_et: Math.round(et * 1000) / 1000, p_trap_mph: Math.round(trap * 100) / 100 }),
};

// ---------------------------------------------------------------- 3D (see world.js)
const PAINTS = ['#C0C0C0', '#101010', '#F2F2F2', '#D81E2C', '#1E5BD8', '#F2C014', '#22A35A', '#FF5FA2', '#7A2CD8', '#FF7A00'];
class CarView extends CarModel { setup(defId, up, paint, rims, style) { super.setup(defId, up || {}, paint, rims, stock(defId).ev, style || {}); } }

// Showroom pricing — mirror of SQL _look_price / _look_worth / _look_cost (server is the authority)
const LP = (k, v) => {
  v = v == null ? null : String(v);
  switch (k) {
    case 'paint': return 800;
    case 'rims': return v === '0' ? 0 : v === '2' ? 600 : 300;
    case 'rim_style': return ({ 1: 1200, 2: 900, 3: 1500, 4: 2500 })[v] || 0;
    case 'stripe': return v == null || v === '0' ? 0 : 700;
    case 'stripe_color': return 200;
    case 'roof_color': return v == null ? 0 : 500;
    case 'text': return v == null ? 0 : 250;
    case 'text_color': return 100;
    case 'number': return v == null ? 0 : 150;
  } return 0;
};
const nz = v => (v === undefined || v === null || v === '' || v === 0) ? null : v;
const lookWorth = (paint, rims, s) => (String(paint).toUpperCase() !== '#C0C0C0' ? 800 : 0) + LP('rims', rims) + LP('rim_style', nz(s.rim_style)) + LP('stripe', nz(s.stripe))
  + LP('roof_color', nz(s.roof_color)) + LP('text', nz(s.text)) + LP('number', s.number ?? null);
function lookCost(o, n) {
  const os = o.style || {}, ns = n.style || {}, diff = k => String(nz(os[k]) ?? '') !== String(nz(ns[k]) ?? '');
  const numDiff = String(os.number ?? '') !== String(ns.number ?? '');
  return (String(o.paint).toUpperCase() !== String(n.paint).toUpperCase() ? 800 : 0)
    + ((o.rims | 0) !== (n.rims | 0) ? LP('rims', n.rims | 0) : 0)
    + (diff('rim_style') ? LP('rim_style', nz(ns.rim_style)) : 0)
    + (diff('stripe') ? LP('stripe', nz(ns.stripe)) : 0)
    + (nz(ns.stripe) && !diff('stripe') && diff('stripe_color') ? 200 : 0)
    + (diff('roof_color') ? LP('roof_color', nz(ns.roof_color)) : 0)
    + (diff('text') ? LP('text', nz(ns.text)) : 0)
    + (nz(ns.text) && !diff('text') && diff('text_color') ? 100 : 0)
    + (numDiff ? LP('number', ns.number ?? null) : 0);
}
const ACCENTS = ['#FFFFFF', '#111111', '#D81E2C', '#1E5BD8', '#F2C014', '#22A35A', '#FF5FA2', '#FF7A00', '#C0C0C0', '#4CC3FF'];
const playerView = new CarView(-2.5), oppView = new CarView(2.5), showCar = new CarView(0, turntable);
playerView.setup('bandit_gt', {}, '#D81E2C', 2); oppView.setup('kaze_rs', {}, '#F2F2F2', 0);

// ---------------------------------------------------------------- state
const S = {
  online: false, tab: 'practice', profile: null, garage: [], market: null, offers: null, races: [],
  selCar: null, theirGarage: null, selTheir: null, terms: null, termsFor: null, title: null,
  f: { email: '', pass: '', user: localStorage.getItem('pk_last_name') || '', asking: '25000', offer: '15000', cash: '1000', opp: '', pinks: true, diff: true, quarter: true },
  off: { car: 0, ai: 1, up: {}, aiUp: {}, look: { paint: '#D81E2C', rims: 2, style: { text: 'PINKS', number: 7, stripe: 1, stripe_color: '#FFFFFF', rim_style: 0 } } },
  draft: null, busy: false, previewKey: '',
};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => n == null ? '—' : '$' + Number(n).toLocaleString();
const num = s => Math.max(0, parseInt(String(s).replace(/[^\d]/g, ''), 10) || 0);
const msg = t => { $('msg').textContent = t || ''; };
const bestCache = new Map();
function best(defId, up) { const k = defId + JSON.stringify(Slots.All.map(s => up[s] | 0)); if (!bestCache.has(k)) bestCache.set(k, bestET(build(defId, up)).et); return bestCache.get(k); }
const upText = up => { const t = Slots.All.filter(s => up?.[s]).map(s => s.slice(0, 3).toUpperCase() + up[s]).join(' '); return t ? '[' + t + ']' : '(stock)'; };

async function refresh() {
  try {
    [S.profile, S.garage, S.market, S.offers, S.races] = await Promise.all([api.profile(), api.garage(), api.market(), api.offers(), api.races()]);
    if (!S.garage.find(c => c.id === S.selCar)) S.selCar = S.garage[0]?.id || null;
  } catch (e) { msg(e.message); }
  render();
}
async function act(fn, ok, then) {
  if (S.busy) return; S.busy = true; msg('…');
  try { const r = await fn(); msg(ok || 'Done'); if (then) then(r); await refresh(); }
  catch (e) { msg(e.message); }
  finally { S.busy = false; render(); }
}

// ---------------------------------------------------------------- UI views
const TABS = [['practice', 'Race'], ['garage', 'Garage'], ['dealer', 'Dealer'], ['races', 'Pinks'], ['market', 'Market']];
function render() {
  const signedIn = S.online && !!auth.access;
  $('who').innerHTML = signedIn && S.profile ? `<b>${esc(S.profile.username)}</b><br><span class="money">${money(S.profile.cash)}</span> · W${S.profile.wins}-L${S.profile.losses}` : S.online ? '' : 'Offline practice';
  $('tabs').innerHTML = signedIn ? TABS.map(([k, n]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${n}</button>`).join('') +
    `<button class="ghost" data-act="refresh">↻</button><button class="ghost" data-act="logout">Log out</button>` :
    (!S.online ? `<button class="ghost" data-act="tologin">Sign in to race for real</button>` : '');
  $('view').innerHTML = !S.online ? viewPractice() : !signedIn ? viewLogin() : ({ garage: viewGarage, dealer: viewDealer, market: viewMarket, races: viewRaces, practice: viewPractice })[S.tab]();
  updatePreview();
}

function viewLogin() {
  return `<h2>Race for pink slips</h2><p class="muted">Build your ride, bet cash or your title. Winner keeps the car.</p>
  <label>Racer name<input type="text" data-f="user" value="${esc(S.f.user)}" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="e.g. Diz"></label>
  <label>Password <span class="muted">(6+ characters)</span><input type="password" id="pw" data-f="pass" value="${esc(S.f.pass)}" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false"></label>
  <label class="row" style="margin-top:4px"><input type="checkbox" onclick="document.getElementById('pw').type = this.checked ? 'text' : 'password'"> Show password</label>
  <div class="actions"><button class="primary" data-act="signin">Sign in</button><button data-act="signup">New racer? Create</button><button class="ghost" data-act="offline">Practice offline</button></div>
  <p class="muted">No email needed. Pick a racer name (letters, numbers, _) and a password you'll remember.</p>`;
}

function viewGarage() {
  if (!S.garage.length) return `<h2>Your garage is empty</h2><p class="muted">Every racer starts with $25,000. Grab a car at the Dealer.</p><button class="primary" data-tab="dealer">Go to Dealer</button>`;
  const car = S.garage.find(c => c.id === S.selCar) || S.garage[0], spec = stock(car.def_id), up = car.upgrades || {}, locked = car.status !== 'garage';
  return `<div class="chips">${S.garage.map(c => `<button class="sm ${c.id === car.id ? 'on' : ''}" data-act="selcar" data-id="${c.id}">${esc(c.name)} <span class="tag">${c.status}</span></button>`).join('')}</div>
  <div class="card"><h2 style="margin:0">${esc(car.name)}</h2><div class="muted">${esc(spec.blurb)}</div>
    <div class="grid" style="margin-top:8px"><span>Title</span><b>${esc(car.title_no)}</b><span>Value</span><b class="money">${money(car.value)}</b>
    <span>Best possible ¼ mile</span><b>${best(car.def_id, up).toFixed(2)}s</b></div></div>
  <h3>Performance</h3><div class="grid">${Slots.All.map(s => { const l = up[s] | 0; return `<span>${Slots.label(s, spec.ev)} <span class="pips">${'■'.repeat(l)}${'□'.repeat(3 - l)}</span></span>
    <button class="sm" ${locked || l >= 3 ? 'disabled' : ''} data-act="upgrade" data-slot="${s}">${l >= 3 ? 'MAX' : money(Slots.Prices[s][l])}</button>`; }).join('')}</div>
  <h2 style="margin-top:18px">Showroom · Customize</h2>${locked ? '<p class="muted">Customizing is locked while the car is listed or in a race.</p>' : viewLook(draftFor(car), true, car)}
  <h3>Sell</h3>${locked ? `<p class="muted">This car is ${car.status === 'listed' ? 'listed on the market' : 'locked in a race'}.</p>` : `
  <button data-act="sellhouse">Sell to the house now — ${money(Math.floor(car.value * 0.65))} (65%)</button>
  <div class="actions"><input type="number" data-f="asking" value="${esc(S.f.asking)}" style="max-width:150px"><button data-act="list">List on market</button></div>`}
  <div class="actions"><button data-act="title">Title history</button><button class="primary" data-act="practicecar">Practice this car vs AI</button></div>
  ${S.title && S.title.car?.id === car.id ? `<div class="card">${S.title.history.map(h => `<div class="muted">${new Date(parseTs(h.at)).toLocaleDateString()} · ${esc(h.from || '—')} → ${esc(h.to || 'House')} (${esc(h.reason)}${h.price != null ? ' ' + money(h.price) : ''})</div>`).join('')}</div>` : ''}`;
}

function draftFor(car) {
  if (!S.draft || S.draft.carId !== car.id) S.draft = { carId: car.id, dirty: false, paint: car.paint, rims: car.rims, style: { ...(car.style || {}) } };
  return S.draft;
}
const curLook = () => (!S.online || S.tab === 'practice') ? S.off.look : S.draft;
const sanitizeText = t => String(t || '').toUpperCase().replace(/[^A-Z0-9 .!#&-]/g, '').slice(0, 12);
function viewLook(d, saveable, car) {
  const st = d.style, $p = (n, show = saveable) => show && n ? ` <span class="muted">$${n.toLocaleString()}</span>` : '';
  const sw = (field, list, cur, extra = '') => `<div class="chips">${extra}${list.map(c => `<button class="swatch ${String(cur).toUpperCase() === c.toUpperCase() ? 'on' : ''}" style="background:${c}" data-look="${field}" data-v="${c}"></button>`).join('')}</div>`;
  const pick = (field, names, cur, price) => `<div class="chips">${names.map((n, i) => `<button class="sm ${(cur | 0) === i ? 'on' : ''}" data-look="${field}" data-v="${i}">${n}${$p(price(i))}</button>`).join('')}</div>`;
  const h = (t, price) => `<h3>${t}${saveable && price ? ` <span class="muted" style="text-transform:none">· ${price}</span>` : ''}</h3>`;
  return `${h('Paint', '$800 respray')}${sw('paint', PAINTS, d.paint)}
  ${h('Rims')}${pick('rim_style', RIM_STYLES, st.rim_style, i => LP('rim_style', i))}${pick('rims', RIMS.map(r => r[1]), d.rims, i => LP('rims', i))}
  ${h('Stripes', '$700 · recolor $200')}${pick('stripe', STRIPES, st.stripe, () => 0)}${st.stripe ? sw('stripe_color', ACCENTS, st.stripe_color || '#FFFFFF') : ''}
  ${h('Roof', '$500 two-tone')}${sw('roof_color', ['#111111', '#F2F2F2', '#C0C0C0', '#D81E2C', '#1E5BD8'], st.roof_color, `<button class="sm ${st.roof_color ? '' : 'on'}" data-look="roof_color" data-v="">Body color</button>`)}
  ${h('Lettering', 'name $250 · number $150')}<div class="actions"><input type="text" maxlength="12" data-lookf="text" value="${esc(st.text || '')}" placeholder="Your name / crew (12)" style="flex:1">
    <input type="number" min="0" max="99" data-lookf="number" value="${st.number ?? ''}" placeholder="#" style="max-width:80px"></div>
  ${sw('text_color', ACCENTS, st.text_color || '#FFFFFF')}
  ${saveable ? checkout(d, car) : '<p class="muted">Try-on only. Style your real cars in the Garage showroom — it adds to their value.</p>'}`;
}
function checkout(d, car) {
  const cost = lookCost({ paint: car.paint, rims: car.rims, style: car.style || {} }, d);
  const dv = Math.floor(.6 * lookWorth(d.paint, d.rims, d.style)) - Math.floor(.6 * lookWorth(car.paint, car.rims, car.style || {}));
  const short = S.profile && cost > S.profile.cash;
  return `<div class="card" style="${d.dirty ? 'position:sticky;bottom:0;' : ''}background:#171c2e">
    <div class="grid"><span>Cost</span><b class="money">${money(cost)}</b><span>Car value</span><b>${money(car.value)} → ${money(car.value + dv)} <span class="muted">(${dv >= 0 ? '+' : ''}${money(dv)})</span></b></div>
    <div class="actions"><button class="primary" data-act="savelook" ${d.dirty && !short ? '' : 'disabled'}>${short ? 'Not enough cash' : cost ? 'Buy & apply ' + money(cost) : 'Apply'}</button>
    ${d.dirty ? '<button class="ghost" data-act="resetlook">Undo</button>' : '<span class="muted">Looks the way it\'s saved</span>'}</div>
    <div class="muted">Customizing adds 60% of what the look is worth to the car's value — house price, market and pinks.</div></div>`;
}

function viewDealer() {
  const house = S.market?.house || [];
  return `<h3>Dealer — brand new</h3>${(S.market?.dealer || []).map(d => `<div class="card"><div class="grid"><span><b>${esc(d.name)}</b><br><span class="muted">${esc(stock(d.def_id).blurb)} · best ¼ ${best(d.def_id, {}).toFixed(2)}s</span></span>
    <span class="actions" style="margin:0"><button class="sm" data-act="previewdef" data-def="${d.def_id}">View</button><button class="primary" data-act="buynew" data-def="${d.def_id}">${money(d.price)}</button></span></div></div>`).join('')}
  <h3>House lot</h3>${house.length ? house.map(h => `<div class="card"><div class="grid"><span><b>${esc(h.car.name)}</b> ${upText(h.car.upgrades)}<br><span class="muted">Value ${money(h.car.value)}</span></span>
    <button data-act="buyhouse" data-id="${h.car.id}">${money(h.price)}</button></div></div>`).join('') : '<p class="muted">Empty. Cars sold to the house show up here.</p>'}`;
}

function viewMarket() {
  const L = S.market?.listings || [], rec = S.offers?.received || [], made = S.offers?.made || [];
  return `<label class="row">Your offer <input type="number" data-f="offer" value="${esc(S.f.offer)}" style="max-width:150px"></label>
  ${L.length ? L.map(l => `<div class="card"><b>${esc(l.car.name)}</b> ${upText(l.car.upgrades)} <span class="muted">· ${esc(l.seller)}</span>
    <div class="grid" style="margin-top:6px"><span>Value</span><b>${money(l.car.value)}</b><span>Asking</span><b class="money">${money(l.asking)}</b><span>Best offer</span><b>${money(l.best_offer)}${l.my_offer != null ? ' <span class="muted">(yours ' + money(l.my_offer) + ')</span>' : ''}</b></div>
    <div class="actions">${l.mine ? `<button data-act="unlist" data-id="${l.listing_id}">Unlist</button>` :
      `<button class="primary" data-act="buynow" data-id="${l.listing_id}">Buy now</button><button data-act="offer" data-id="${l.listing_id}">Offer ${money(num(S.f.offer))}</button>`}</div></div>`).join('') : '<p class="muted">No cars for sale right now.</p>'}
  <h3>Offers on your cars</h3>${rec.length ? rec.map(o => `<div class="card">${esc(o.buyer)} offers <b class="money">${money(o.amount)}</b> for your ${esc(o.car.name)} <span class="muted">(asking ${money(o.asking)})</span>
    <div class="actions"><button class="primary" data-act="acceptoffer" data-id="${o.offer_id}">Accept</button><button data-act="declineoffer" data-id="${o.offer_id}">Decline</button></div></div>`).join('') : '<p class="muted">None yet.</p>'}
  <h3>Your offers</h3>${made.length ? made.map(o => `<div class="card">${money(o.amount)} on ${esc(o.car.name)} <span class="tag">${esc(o.status)}</span>
    ${o.status === 'pending' ? `<div class="actions"><button class="sm" data-act="withdraw" data-id="${o.offer_id}">Withdraw</button></div>` : ''}</div>`).join('') : '<p class="muted">None.</p>'}
  <p class="muted">Offer cash is held until the seller accepts, declines, or you withdraw.</p>`;
}

function viewRaces() {
  const mine = S.garage.filter(c => c.status === 'garage');
  return `<h3>Call someone out</h3>
  <div class="actions"><input type="text" data-f="opp" value="${esc(S.f.opp)}" placeholder="Racer name" style="flex:1"><button data-act="theirgarage">Their garage</button></div>
  ${S.theirGarage ? (S.theirGarage.length ? `<div class="muted">Their car — what you're racing for:</div><div class="chips">${S.theirGarage.map(c => `<button class="sm ${S.selTheir === c.id ? 'on' : ''}" data-act="seltheir" data-id="${c.id}">${esc(c.name)} ${money(c.value)}</button>`).join('')}</div>` : '<p class="muted">They have no cars available.</p>') : ''}
  <div class="muted">Your car:</div><div class="chips">${mine.map(c => `<button class="sm ${S.selCar === c.id ? 'on' : ''}" data-act="selcar" data-id="${c.id}">${esc(c.name)} ${money(c.value)}</button>`).join('') || '<span class="muted">No free cars.</span>'}</div>
  <label class="row"><input type="checkbox" data-f="pinks" ${S.f.pinks ? 'checked' : ''}> Race for <b>PINKS</b> (winner takes the loser's car + title)</label>
  ${S.f.pinks ? `<label class="row"><input type="checkbox" data-f="diff" ${S.f.diff ? 'checked' : ''}> Cheaper car pays the value difference in cash</label>` : ''}
  <div class="actions"><label class="row" style="margin:0">Cash bet each <input type="number" data-f="cash" value="${esc(S.f.cash)}" style="max-width:120px"></label>
    <label class="row" style="margin:0"><input type="checkbox" data-f="quarter" ${S.f.quarter ? 'checked' : ''}> ¼ mile</label></div>
  <button class="primary" style="width:100%;margin-top:6px" data-act="challenge" ${S.selCar && S.selTheir ? '' : 'disabled'}>Send challenge</button>
  <p class="muted">Once both accept, the deal is locked. Back out or drop mid-race and you get 48 hours to come back — or you forfeit everything on the line.</p>
  <h3>Your races</h3>${S.races.length ? S.races.map(raceCard).join('') : '<p class="muted">No races yet.</p>'}`;
}

function raceCard(s) {
  const me = S.profile?.username, st = s.status;
  let btns = '';
  if (st === 'pending') btns = s.i_am_challenger ? `<button class="sm" data-act="declinerace" data-id="${s.id}">Cancel</button>` :
    `<button class="sm" data-act="terms" data-id="${s.id}">See terms</button><button class="sm primary" data-act="acceptrace" data-id="${s.id}">Accept</button><button class="sm" data-act="declinerace" data-id="${s.id}">Decline</button>`;
  else if (st === 'accepted' || st === 'racing') btns = `<button class="primary" data-act="toline" data-id="${s.id}">GO TO THE LINE</button>`;
  else if (st === 'paused') btns = s.left_by === me ? `<button class="primary" data-act="rejoin" data-id="${s.id}">Come back and race (before ${new Date(parseTs(s.deadline)).toLocaleString()})</button>` :
    `<span class="muted">${esc(s.left_by)} left. They have until ${new Date(parseTs(s.deadline)).toLocaleString()} to return or they forfeit to you.</span>`;
  else btns = `<span class="muted">Winner: <b>${esc(s.winner || 'none')}</b> — ${esc(s.result_reason || '')}${s.pot_paid ? ' · pot ' + money(s.pot_paid) : ''}</span>`;
  const t = S.terms && S.termsFor === s.id && st === 'pending' ? `<div class="muted" style="margin-top:6px">Their car ${money(S.terms.challenger_value)} vs yours ${money(S.terms.opponent_value)}. Difference ${money(S.terms.diff_amount)}${S.terms.diff_payer ? ' paid by ' + esc(S.terms.diff_payer) : ''}. Cash ${money(S.terms.cash_bet)} each.</div>` : '';
  return `<div class="card"><span class="tag ${['accepted', 'racing'].includes(st) ? 'live' : ''}">${st}</span>
    <div style="margin:6px 0"><b>${esc(s.challenger)}</b> (${esc(s.challenger_car.name)}) vs <b>${esc(s.opponent)}</b> (${esc(s.opponent_car.name)})</div>
    <div class="muted">${s.pinks ? 'PINKS' : 'Cash race'}${s.cash_bet ? ' + ' + money(s.cash_bet) + ' each' : ''} · ${s.track_m === 201 ? '⅛' : '¼'} mile${s.diff_amount ? ' · ' + esc(s.diff_payer) + ' covers ' + money(s.diff_amount) + ' difference' : ''}${s.pot ? ' · pot ' + money(s.pot) : ''}</div>${t}
    <div class="actions">${btns}</div></div>`;
}

// Practice: race the car you actually own (its bought upgrades + look) against an AI matched to it. No sliders.
function practiceCar() {
  const mine = S.online && auth.access ? S.garage : [];
  if (mine.length) {
    const c = mine.find(c => c.id === S.pracCar) || mine.find(c => c.id === S.selCar) || mine[0];
    return { def: c.def_id, up: c.upgrades || {}, paint: c.paint, rims: c.rims, style: c.style || {}, value: c.value, name: c.name, id: c.id };
  }
  if (S.online && auth.access) return { def: 'bolt_s', up: {}, paint: '#C0C0C0', rims: 0, style: { text: 'LOANER', stripe: 2, stripe_color: '#FF3D8B' }, value: 12000, name: 'House loaner (Bolt S)' };
  const id = CarIds[S.off.car], l = S.off.look;
  return { def: id, up: {}, paint: l.paint, rims: l.rims, style: l.style, value: stock(id).baseValue, name: stock(id).name };
}
function matchedAI(me) {
  const near = CarIds.filter(id => { const v = stock(id).baseValue; return v >= me.value * .5 && v <= me.value * 1.05; });
  const def = (near.length ? near : CarIds)[Math.floor(Math.random() * (near.length || CarIds.length))];
  const total = Math.max(0, Object.values(me.up).reduce((a, b) => a + (b | 0), 0) - Math.floor(Math.random() * 2)), up = {};
  for (let i = 0; i < total; i++) { const s = Slots.All[Math.floor(Math.random() * 6)]; if ((up[s] | 0) < 3) up[s] = (up[s] | 0) + 1; }
  return { def, up };
}
const RACE_TYPES = [
  { key: 'q', kind: 'drag', track: 'q', title: 'Street · ¼ mile', sub: 'Standing start. Launch on green.' },
  { key: 'e', kind: 'drag', track: 'e', title: 'Street · ⅛ mile', sub: 'Short and quick. Reaction time is everything.' },
  { key: 'r', kind: 'roll', track: 'q', title: 'Highway Roll', sub: 'Cruise side by side at 40 mph, floor it on green.' },
];
function viewPractice() {
  const me = practiceCar(), mine = S.online && auth.access ? S.garage : [], signed = S.online && auth.access;
  const pay = signed ? '<span class="money">Win $1,000</span> · lose, still get <span class="money">$250</span>' : 'Practice — no money on the line';
  const card = t => {
    const searching = S.searching && S.searching.key === t.kind + (t.track === 'e' ? 201 : 402);
    return `<div class="card"><div class="grid"><span><b style="font-size:17px">${t.title}</b><br><span class="muted">${t.sub}</span><br><span style="font-size:13px">${pay}</span></span>
      ${searching ? `<button class="ghost" data-act="cancelsearch">Cancel</button>` : `<button class="primary" style="padding:14px 18px;font-weight:900" data-act="practice" data-kind="${t.kind}" data-t="${t.track}" ${S.searching ? 'disabled' : ''}>START</button>`}</div>
      ${searching ? '<div class="muted" style="margin-top:6px"><b>Finding a racer…</b> If nobody\'s on in your class, another driver takes the lane.</div>' : ''}</div>`;
  };
  return `<h2>Pick a race</h2>
  <div class="muted">Your car: <b>${esc(me.name)}</b>${Object.keys(me.up).length ? ' · ' + Slots.All.filter(s => me.up[s]).map(s => Slots.label(s, stock(me.def).ev) + ' ' + me.up[s]).join(' · ') : ' · stock'}</div>
  ${mine.length > 1 ? `<div class="chips">${mine.map(c => `<button class="sm ${c.id === me.id ? 'on' : ''}" data-act="praccar" data-id="${c.id}">${esc(c.name)}</button>`).join('')}</div>` : ''}
  ${!signed ? `<div class="chips">${CarIds.map((id, i) => `<button class="sm ${S.off.car === i ? 'on' : ''}" data-act="offcar" data-i="${i}">${stock(id).name}</button>`).join('')}</div>` : ''}
  ${RACE_TYPES.map(card).join('')}
  <div class="card"><div class="grid"><span><b style="font-size:17px">Pink Slips</b><br><span class="muted">Call out a player. Winner takes the loser's car and title.</span><br><span style="font-size:13px"><span class="money">Winner +$1,000</span> house bonus · loser +$250</span></span>
    <button class="primary" style="padding:14px 18px;font-weight:900" data-act="topinks" ${signed ? '' : 'disabled'}>START</button></div>
    ${signed ? '' : '<div class="muted" style="margin-top:6px">Sign in to race for pinks.</div>'}</div>`;
}

function updatePreview() {
  if (R.phase !== 'idle') return;
  let key, setup;
  if (S.online && auth.access && S.tab === 'dealer' && S.previewDef) {
    key = 'dealer:' + S.previewDef; setup = () => showCar.setup(S.previewDef, {}, '#C0C0C0', 0, {});
  } else if (S.online && auth.access && S.tab !== 'practice') {
    const car = S.garage.find(c => c.id === S.selCar);
    if (!car) return;
    const d = draftFor(car);
    key = JSON.stringify([car.def_id, car.upgrades, d.paint, d.rims, d.style]); setup = () => showCar.setup(car.def_id, car.upgrades || {}, d.paint, d.rims, d.style);
  } else {
    const me = practiceCar();
    key = JSON.stringify(['prac', me.def, me.up, me.paint, me.rims, me.style]); setup = () => showCar.setup(me.def, me.up, me.paint, me.rims, me.style);
  }
  if (key !== S.previewKey) { S.previewKey = key; setup(); }
}

// ---------------------------------------------------------------- UI events
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.f) { S.f[t.dataset.f] = t.type === 'checkbox' ? t.checked : t.value; if (t.type === 'checkbox') render(); return; }
  if (t.dataset.lookf) {
    const d = curLook(); if (!d) return;
    if (t.dataset.lookf === 'text') { const v = sanitizeText(t.value); if (v !== t.value.toUpperCase()) t.value = v; d.style.text = v || undefined; }
    else { const n = t.value === '' ? undefined : Math.max(0, Math.min(99, parseInt(t.value, 10) || 0)); d.style.number = n; }
    d.dirty = true; updatePreview(); const sb = document.querySelector('[data-act=savelook]'); if (sb) sb.disabled = false; return;
  }
});
document.addEventListener('toggle', e => { if (e.target.id === 'lookbox') S.off.lookOpen = e.target.open; }, true);
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.tab) { S.tab = b.dataset.tab; render(); return; }
  if (b.dataset.look) {
    const d = curLook(), f = b.dataset.look, v = b.dataset.v; if (!d) return;
    if (f === 'paint') d.paint = v; else if (f === 'rims') d.rims = +v;
    else if (['rim_style', 'stripe'].includes(f)) d.style[f] = +v;
    else d.style[f] = v || undefined;
    d.dirty = true; render(); return;
  }
  const a = b.dataset.act, id = b.dataset.id; if (!a) return;
  const car = S.garage.find(c => c.id === S.selCar);
  const H = {
    refresh: () => { msg(''); refresh(); },
    logout: () => { Auth.logout(); S.profile = null; render(); },
    tologin: () => { S.online = true; render(); },
    offline: () => { S.online = false; render(); },
    signin: () => authDo(false), signup: () => authDo(true),
    selcar: () => { S.selCar = id; S.title = null; render(); },
    upgrade: () => act(() => api.upgrade(car.id, b.dataset.slot), Slots.label(b.dataset.slot, stock(car.def_id).ev) + ' installed'),
    savelook: () => { const d = S.draft; act(() => api.customize(car.id, d.paint, d.rims, d.style), 'Look applied', r => { S.draft = null; msg(r.charged ? `Paid ${money(r.charged)} · car now worth ${money(r.value)}` : 'Look applied'); }); },
    previewdef: () => { S.previewDef = b.dataset.def; render(); },
    resetlook: () => { S.draft = null; render(); },
    sellhouse: () => confirm(`Sell ${car.name} to the house for ${money(Math.floor(car.value * .65))}?`) && act(() => api.sellHouse(car.id), 'Sold to the house'),
    list: () => act(() => api.list(car.id, num(S.f.asking)), 'Listed — players can buy it or make offers'),
    title: () => act(() => api.title(car.id), 'Title loaded', r => S.title = r),
    practicecar: () => { S.pracCar = car.id; streetRace(QUARTER); },
    buynew: () => act(() => api.buyNew(b.dataset.def), 'Bought — the title is in your name', r => { S.selCar = r.id; S.tab = 'garage'; }),
    buyhouse: () => act(() => api.buyHouse(id), 'Bought from the house'),
    unlist: () => act(() => api.unlist(id), 'Unlisted'),
    buynow: () => confirm('Buy this car at the asking price?') && act(() => api.buyNow(id), 'Bought — title transferred'),
    offer: () => act(() => api.offer(id, num(S.f.offer)), 'Offer sent (cash held)'),
    acceptoffer: () => confirm('Accept this offer and sell the car?') && act(() => api.accept(id), 'Sold'),
    declineoffer: () => act(() => api.decline(id), 'Declined'),
    withdraw: () => act(() => api.withdraw(id), 'Withdrawn, cash returned'),
    theirgarage: () => act(() => api.garageOf(S.f.opp.trim()), 'Loaded', r => { S.theirGarage = r; S.selTheir = null; }),
    seltheir: () => { S.selTheir = id; render(); },
    challenge: () => act(() => api.challenge(S.f.opp.trim(), S.selCar, S.selTheir, S.f.pinks, num(S.f.cash), S.f.diff, S.f.quarter ? 402 : 201), 'Challenge sent — your car is locked until they answer'),
    terms: () => act(() => api.terms(id), 'Terms loaded', r => { S.terms = r; S.termsFor = id; }),
    acceptrace: () => confirm('Accept? Once accepted the bet is locked in.') && act(() => api.acceptRace(id), 'Deal locked. Go to the line.'),
    declinerace: () => act(() => api.declineRace(id), 'Done'),
    toline: () => startOnline(S.races.find(s => s.id === id)),
    rejoin: () => act(() => api.rejoin(id), 'Back in — stage up', r => startOnline(r)),
    offcar: () => { S.off.car = +b.dataset.i; render(); },
    practice: () => streetRace(b.dataset.t === 'e' ? EIGHTH : QUARTER, b.dataset.kind || 'drag'),
    topinks: () => { S.tab = 'races'; render(); },
    cancelsearch: () => { if (S.searching) { S.searching.cancel = true; msg('Cancelling…'); } },
    praccar: () => { S.pracCar = id; render(); },
  };
  H[a] && H[a]();
});
async function streetRace(track, kind = 'drag') {
  const me = practiceCar();
  if (!(S.online && auth.access)) { const ai = matchedAI(me); return startPractice(me.def, me.up, me.paint, me.rims, ai.def, ai.up, track, me.style, null, randomRacer(), kind); }
  if (S.busy || S.searching) return;
  const t = track === EIGHTH ? 201 : 402, carId = me.id || null;
  S.searching = { since: Date.now(), cancel: false, key: kind + track }; S.tab = 'practice'; render();
  try {
    let m = null;
    for (let i = 0; i < 8 && !S.searching.cancel; i++) {          // ~8s looking for a live racer in your class
      const r = await api.findStreet(carId, t, kind);
      if (r.match) { m = r.match; break; }
      await new Promise(res => setTimeout(res, 1000));
    }
    if (!m) { const c = await api.cancelStreet(); if (c.match) m = c.match; }
    if (m) { S.searching = null; return startStreetMatch(m); }
    if (S.searching.cancel) { S.searching = null; msg(''); return render(); }
    const run = await api.startAI(carId, t, kind);
    S.searching = null; msg('');
    const look = run.my_look || { paint: me.paint, rims: me.rims, style: me.style };
    startPractice(run.def_id, run.up || {}, look.paint, look.rims, run.ai_def, run.ai_up || {}, track, look.style, run,
                  { name: run.ai_name, ...(run.ai_look || {}) }, kind);
  } catch (e) { S.searching = null; msg(e.message); render(); }
}
// offline stand-in: a named racer with a random look
const NAMES = ['NitroNina', 'Slick_Rick', 'Lil_Boost', 'GhostShift', 'Kash_303', 'BlazeGT', 'Queso_King', 'Ace_Wheelz', 'Smokey_Dee', 'NovaRay'];
function randomRacer() {
  return { name: NAMES[Math.floor(Math.random() * NAMES.length)], paint: PAINTS[Math.floor(Math.random() * PAINTS.length)], rims: Math.floor(Math.random() * 6),
    style: { rim_style: Math.floor(Math.random() * 5), stripe: Math.floor(Math.random() * 4), stripe_color: ACCENTS[Math.floor(Math.random() * 4)], number: Math.floor(Math.random() * 100) } };
}

async function authDo(up) {
  msg('…');
  if (!S.f.user.trim() || !S.f.pass) { msg('Enter your racer name and password.'); return; }
  try { up ? await Auth.signUp(S.f.user, S.f.pass) : await Auth.signIn(S.f.user, S.f.pass); S.f.pass = ''; msg(up ? 'Welcome to PINKS — grab a car at the Dealer.' : ''); await refresh(); }
  catch (e) { msg(e.message); }
}

// ---------------------------------------------------------------- race director
const R = { phase: 'idle', online: false, sim: null, ai: null, aiShift: 0, aiRt: 0, tree: 0, green: 0, rt: 0, t0: 0, status: '',
  session: null, attempt: 0, oppDist: 0, oppShown: 0, nextNet: 0, busy: false, submitted: false, auto: false };
const raceNow = () => (R.online || R.streetMode) ? serverNow() : performance.now() / 1000 - R.t0;

function startPractice(myDef, myUp, myPaint, myRims, aiDef, aiUp, track, myStyle, run = null, opp = null, kind = 'drag') {
  const v0 = kind === 'roll' ? ROLL_MPS : 0;
  Object.assign(R, { online: false, session: null, v0, kind, pOff: 0, sim: new DragSim(build(myDef, myUp), track, v0), ai: new DragSim(build(aiDef, aiUp), track, v0),
    aiShift: bestET(build(aiDef, aiUp), track, v0).shiftRpm, aiRt: 0.15 + Math.random() * 0.2, t0: performance.now() / 1000, tree: 2, rt: 0, submitted: false, oppDist: 0, oppShown: 0,
    aiRun: run, aiScale: .93 });   // offline AI runs ~7% off its best so it is beatable
  if (run) {   // server decided the AI's run; play the AI car so it finishes exactly on the server's time
    R.aiRt = run.ai_rt_ms / 1000;
    const b = bestET(build(aiDef, aiUp), track, v0); R.aiShift = b.shiftRpm; R.aiScale = b.et / Number(run.ai_et);
  }
  R.green = R.tree + AMBER_TO_GREEN;
  opp = opp || randomRacer(); R.oppName = opp.name; R.streetMode = false; R.match = null;
  playerView.setup(myDef, myUp, myPaint, myRims, myStyle); oppView.setup(aiDef, aiUp, opp.paint, opp.rims, opp.style); newSounds(myUp, aiUp);
  buildTach(R.sim.spec);
  const prize = run && run.paid ? `\nWin ${money(run.win_prize)} · lose, still get ${money(run.lose_prize)}` : run ? '\nDaily payouts used up — this one is just for fun' : '';
  setPhase('ready', `${kind === 'roll' ? 'HIGHWAY ROLL · 40 mph start\n' : ''}vs ${opp.name} · ${stock(aiDef).name}${run && run.loaner ? '\nYou\'re in the house loaner' : ''}${prize}\nPress START RACE when you're ready`);
}
function startStreetMatch(m) {
  const v0 = m.kind === 'roll' ? ROLL_MPS : 0;
  Object.assign(R, { online: false, streetMode: true, match: m, session: null, ai: null, aiRun: null, rt: 0, submitted: false, oppDist: 0, oppShown: 0, nextNet: 0,
    v0, kind: m.kind || 'drag', pOff: 0, sim: new DragSim(build(m.my_def, m.my_up || {}), m.track_m === 201 ? EIGHTH : QUARTER, v0), oppName: m.opp_name });
  R.tree = parseTs(m.start_at) / 1000; R.green = R.tree + AMBER_TO_GREEN;
  const ml = m.my_look || {}, ol = m.opp_look || {};
  playerView.setup(m.my_def, m.my_up || {}, ml.paint, ml.rims, ml.style); oppView.setup(m.opp_def, m.opp_up || {}, ol.paint, ol.rims, ol.style); newSounds(m.my_up || {}, m.opp_up || {}, build(m.opp_def, m.opp_up || {}));
  buildTach(R.sim.spec);
  setPhase('countdown', `${m.kind === 'roll' ? 'HIGHWAY ROLL · 40 mph start\n' : ''}vs ${m.opp_name} · ${stock(m.opp_def).name}\nWin $1,000 · lose, still get $250\nGet ready… launch on GREEN`);
}
function applyStreet(s) {
  if (!s || R.phase === 'idle' || !R.streetMode) return;
  R.match = s; R.oppDist = s.opp_dist || 0;
  if (s.status === 'finished' && R.phase !== 'done') {
    const head = s.i_won ? 'YOU WIN' : s.winner ? 'YOU LOSE' : 'NO WINNER';
    const opp = s.opp_et != null ? `${s.opp_name} ${(s.opp_rt / 1000).toFixed(3)} + ${Number(s.opp_et).toFixed(3)}` : `${s.opp_name} didn't finish`;
    setBoard([R.sim.et ? R.sim.et.toFixed(3) : '---', R.sim.trap ? R.sim.trap.toFixed(1) + ' MPH' : ''], [s.opp_et != null ? Number(s.opp_et).toFixed(3) : 'DNF', s.opp_name.slice(0, 10).toUpperCase()]);
    setPhase('done', `${head}${s.my_pay ? `  +${money(s.my_pay)}` : ''} — ${s.result_reason}\nYou ${(R.rt / 1000).toFixed(3)} + ${R.sim.et ? R.sim.et.toFixed(3) : '—'}  |  ${opp}`);
  }
}
async function submitStreet() {
  if (R.submitted) return; R.submitted = true;
  for (let i = 0; i < 5; i++) {
    try { applyStreet(await api.streetSubmit(R.match.match_id, R.rt, R.sim.et, R.sim.trap)); return; }
    catch (e) { R.status = 'Retrying: ' + e.message; await new Promise(r => setTimeout(r, 1200)); }
  }
}
function startOnline(s) {
  R.v0 = 0; R.kind = 'drag'; R.pOff = 0;
  if (!s) return;
  const meC = s.i_am_challenger, my = meC ? s.challenger_car : s.opponent_car, th = meC ? s.opponent_car : s.challenger_car;
  Object.assign(R, { online: true, session: s, sim: new DragSim(build(my.def_id, my.upgrades || {}), s.track_m === 201 ? EIGHTH : QUARTER), ai: null,
    rt: 0, submitted: false, oppDist: 0, oppShown: 0, nextNet: 0 });
  playerView.setup(my.def_id, my.upgrades || {}, my.paint, my.rims, my.style); oppView.setup(th.def_id, th.upgrades || {}, th.paint, th.rims, th.style); newSounds(my.upgrades || {}, th.upgrades || {}, build(th.def_id, th.upgrades || {}));
  buildTach(R.sim.spec);
  setPhase('staging', 'Waiting for both racers to stage…');
}
function setPhase(p, status) {
  if (p === 'staging' || p === 'ready' || (p === 'countdown' && R.phase === 'idle')) setBoard(['READY', 'LEFT LANE'], ['READY', 'RIGHT LANE']);
  if (p === 'idle') setTree({});
  if (p === 'done' && R.phase !== 'done') {
    R.won = /^YOU WIN/.test(status || ''); R.doneT = 0; stinger(R.won);
    if (R.won) { celebrate(playerView.lane, R.camZ || 0); $('h-status').classList.add('win'); }
    setTimeout(() => { if (R.phase === 'done') musicLevel(.3, 2); }, R.won ? 3500 : 2200);
  }
  if (p !== 'done') $('h-status').classList.remove('win');
  $('hud').classList.toggle('done', p === 'done');
  R.phase = p; if (status != null) R.status = status; $('hud').classList.toggle('show', p !== 'idle'); $('ui').classList.toggle('hidden', p !== 'idle'); }
function closeRace() { stopSounds(); clearFx(); musicLevel(.3); R.gas = false; R.streetMode = false; setPhase('idle'); R.sim = R.ai = null; playerView.set(0, 0); oppView.set(0, 0); playerView.nos(false, 0); oppView.nos(false, 0); S.previewKey = ''; if (S.online && auth.access) refresh(); else render(); }

function startTree() {
  if (R.phase !== 'ready') return;
  R.t0 = performance.now() / 1000; R.tree = 1.2; R.green = R.tree + AMBER_TO_GREEN;
  setPhase('countdown', `vs ${R.oppName}\nHold GAS on GREEN`);
}
// ---- sound + gas pedal
function stopSounds() { if (R.snd) R.snd.stop(); if (R.osnd) R.osnd.stop(); R.snd = R.osnd = null; }
function newSounds(myUp, oppUp, oppSpec = null) {
  stopSounds(); audioInit(); clearFx(); R.musicCut = false; R.doneT = 0; R.won = false; R.introT = 0; musicLevel(.5);
  R.snd = new EngineSound(R.sim.spec, myUp); R.oppSpecSnd = oppSpec;
  const os = R.ai ? R.ai.spec : oppSpec; R.osnd = os ? new EngineSound(os, oppUp, .32) : null; R.oppIdle = os ? { rpm: os.idle, v: 0, gear: 0, spec: os } : null;
}
function gasDown() { audioInit(); R.gas = true; $('p-launch').classList.add('down'); pressLaunch(); }
function gasUp() { R.gas = false; $('p-launch').classList.remove('down'); }
function soundTick() {
  const s = R.sim; if (!s) return;
  if (s.launched) s.throttle = R.gas ? 1 : 0;
  const thr = s.finished ? 0 : s.launched ? (R.gas ? 1 : 0) : R.v0 ? .25 : 0;
  if (R.snd && R.snd.update(s, thr) === 'pop') playerView.pop();
  if (R.osnd) {
    const o = R.ai || R.oppIdle, othr = R.ai ? (R.ai.launched && !R.ai.finished ? 1 : R.v0 && !R.ai.launched ? .25 : 0) : (R.oppShown > 0 && R.phase === 'running' ? 1 : 0);
    if (!R.ai && R.oppIdle) { R.oppIdle.rpm = othr ? R.oppIdle.spec.redline * .8 : R.oppIdle.spec.idle; }
    if (R.osnd.update(o, othr) === 'pop') oppView.pop();
  }
}
function pressLaunch() {
  const s = R.sim; if (!s || s.launched || !['countdown', 'running'].includes(R.phase)) return;
  if (raceNow() < R.tree) return;
  R.rt = Math.round((raceNow() - R.green) * 1000); s.launch(); R.phase = 'running';
  R.pOff = R.v0 ? Math.max(0, raceNow() - R.green) * R.v0 : 0;
  if (R.rt < 0) R.status = `RED LIGHT (${R.rt} ms)`; else R.status = '';
}
const pressShift = () => R.sim && R.sim.shiftUp();
const pressNos = () => R.sim && R.sim.fireNos();

async function netTick() {
  if (R.busy || performance.now() < R.nextNet) return;
  R.busy = true;
  if (R.streetMode) {
    try { R.nextNet = performance.now() + 330; applyStreet(await api.streetPoll(R.match.match_id, R.sim.dist)); }
    catch (e) { R.status = 'Connection: ' + e.message; } finally { R.busy = false; }
    return;
  }
  try {
    if (R.phase === 'staging') { R.nextNet = performance.now() + 1000; applySession(await api.ready(R.session.id)); }
    else { R.nextNet = performance.now() + 330; applySession(await api.heartbeat(R.session.id, R.sim.dist)); }
  } catch (e) { R.status = 'Connection: ' + e.message; }
  finally { R.busy = false; }
}
async function submitRun() {
  if (R.submitted) return; R.submitted = true;
  for (let i = 0; i < 5; i++) {
    try { applySession(await api.submit(R.session.id, R.attempt, R.rt, R.sim.et, R.sim.trap)); return; }
    catch (e) { R.status = 'Retrying submit: ' + e.message; await new Promise(r => setTimeout(r, 1500)); }
  }
}
function applySession(s) {
  if (!s || typeof s !== 'object' || R.phase === 'idle') return;
  R.session = s; R.oppDist = (s.i_am_challenger ? s.opponent_dist : s.challenger_dist) || 0;
  switch (s.status) {
    case 'racing':
      if (R.phase === 'staging') { R.attempt = s.attempt; R.tree = parseTs(s.start_at) / 1000; R.green = R.tree + AMBER_TO_GREEN; setPhase('countdown', 'Both staged. Hold GAS on GREEN'); }
      break;
    case 'accepted':
      if (R.phase !== 'staging') { R.sim = new DragSim(R.sim.spec, R.sim.trackM); R.submitted = false; R.rt = 0; R.oppShown = 0; setPhase('staging', s.result_reason || 'Re-run — stage up'); }
      break;
    case 'paused':
      setPhase('done', `${s.left_by} left the race (${s.result_reason}).\nThey have until ${new Date(parseTs(s.deadline)).toLocaleString()} to come back or they forfeit.`); break;
    case 'finished': case 'forfeited': {
      const won = s.winner === S.profile?.username;
      const bonus = won ? s.winner_bonus : s.loser_bonus;
      let t = `${won ? 'YOU WIN' : 'YOU LOSE'} — ${s.result_reason}\n${won ? `Pot ${money(s.pot_paid)}` : 'Pot lost'}${s.pinks ? (won ? ' + their pink slip' : ' + your pink slip') : ''}${bonus ? ` · house pays you ${money(bonus)}` : ''}`;
      for (const r of s.runs || []) t += `\n${r.racer}: RT ${(r.reaction_ms / 1000).toFixed(3)}  ET ${Number(r.et).toFixed(3)} @ ${r.trap_mph} mph${r.foul ? ' RED' : r.invalid ? ' INVALID' : ''}`;
      setPhase('done', t); break;
    }
    case 'cancelled': case 'declined': setPhase('done', 'Race ' + s.status + ': ' + (s.result_reason || '')); break;
  }
}
function onPlayerFinished() {
  setBoard([R.sim.et.toFixed(3), R.sim.trap.toFixed(1) + ' MPH'], R.ai && R.ai.finished ? [R.ai.et.toFixed(3), R.ai.trap.toFixed(1) + ' MPH'] : ['---', 'RUNNING']);
  R.status = `${R.sim.et.toFixed(3)}s @ ${R.sim.trap.toFixed(1)} mph · RT ${(R.rt / 1000).toFixed(3)}`;
  if (R.streetMode) { R.phase = 'waiting'; R.status += `\nWaiting on ${R.oppName}…`; submitStreet(); }
  else if (R.online) { R.phase = 'waiting'; R.status += '\nWaiting on your opponent…'; submitRun(); }
  else if (R.aiRun) settleStreet();
  else if (R.ai.finished) finishPractice(); else R.phase = 'waiting';
}
async function settleStreet() {
  R.phase = 'waiting'; R.status += '\nChecking result…';
  const run = R.aiRun, aiEt = Number(run.ai_et), them = R.aiRt + aiEt;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await api.finishAI(run.run_id, R.rt, R.sim.et, R.sim.trap);
      setBoard([R.sim.et.toFixed(3), R.sim.trap.toFixed(1) + ' MPH'], [aiEt.toFixed(3), 'HOUSE']);
      setBoard([R.sim.et.toFixed(3), R.sim.trap.toFixed(1) + ' MPH'], [aiEt.toFixed(3), R.oppName.slice(0, 10).toUpperCase()]);
      const head = r.invalid ? 'RUN NOT COUNTED' : r.won ? 'YOU WIN' : R.rt < 0 ? 'RED LIGHT — you lose' : 'YOU LOSE';
      setPhase('done', `${head}${r.payout ? `  +${money(r.payout)}` : ''}\nYou ${(R.rt / 1000).toFixed(3)} + ${R.sim.et.toFixed(3)}  |  ${R.oppName} ${R.aiRt.toFixed(3)} + ${aiEt.toFixed(3)}\nCash: ${money(r.cash)}`);
      return;
    } catch (e) { R.status = 'Retrying: ' + e.message; await new Promise(res => setTimeout(res, 1200)); }
  }
  setPhase('done', R.status);
}
function finishPractice() {
  if (R.aiRun) return;
  setBoard([R.sim.et.toFixed(3), R.sim.trap.toFixed(1) + ' MPH'], [R.ai.et.toFixed(3), R.ai.trap.toFixed(1) + ' MPH']);
  const me = R.rt / 1000 + R.sim.et, them = R.aiRt + R.ai.et, win = R.rt >= 0 && me < them;
  setPhase('done', `${win ? 'YOU WIN' : R.rt < 0 ? 'RED LIGHT — you lose' : 'YOU LOSE'}\nYou ${(R.rt / 1000).toFixed(3)} + ${R.sim.et.toFixed(3)}  |  ${R.oppName} ${R.aiRt.toFixed(3)} + ${R.ai.et.toFixed(3)}`);
}

$('p-launch').addEventListener('pointerdown', e => { e.preventDefault(); try { $('p-launch').setPointerCapture(e.pointerId); } catch {} gasDown(); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => $('p-launch').addEventListener(ev, gasUp));
$('h-mute').textContent = isMuted() ? '🔇' : '🔊';
$('h-mute').addEventListener('click', () => { audioInit(); setMuted(!isMuted()); $('h-mute').textContent = isMuted() ? '🔇' : '🔊'; });
addEventListener('pointerdown', () => { audioInit(); if (!S.musicOn) { S.musicOn = true; musicLevel(R.sim ? .5 : .3); } }, { capture: true });
addEventListener('keyup', e => { if (e.code === 'Space') gasUp(); });
$('p-start').addEventListener('click', () => startTree());
$('p-start').addEventListener('pointerup', e => { e.preventDefault(); audioInit(); startTree(); });
$('p-shift').addEventListener('pointerdown', e => { e.preventDefault(); pressShift(); });
$('p-nos').addEventListener('pointerdown', e => { e.preventDefault(); pressNos(); });
$('h-auto').addEventListener('change', e => R.auto = e.target.checked);
$('h-back').addEventListener('click', e => {
  if (!SHG) return; e.stopImmediatePropagation();
  if (frameErrs >= 30) return shgPost('cancel');
  if (R.phase === 'done') return shgPost(R.won ? 'win' : 'lose');
  if (confirm('Forfeit the race? You lose the stake.')) shgPost('lose');
}, true);
$('h-back').addEventListener('click', async () => {
  if (R.phase === 'done' || (!R.online && !R.streetMode)) return closeRace();
  if (R.streetMode) { if (confirm('Leave this race? You\'ll lose it.')) { R.streetMode = false; closeRace(); } return; }
  if (!confirm('Back out? The deal stays locked: you get 48 hours to come back or you forfeit.')) return;
  try { applySession(await api.leave(R.session.id)); } catch (e) { R.status = e.message; }
  setPhase('done');
});
addEventListener('keydown', e => {
  if (R.phase === 'idle' || e.repeat) return;
  if (e.code === 'Space') { e.preventDefault(); if (R.phase === 'ready') startTree(); else gasDown(); }
  if (e.code === 'ArrowUp' || e.code === 'ShiftRight') { e.preventDefault(); pressShift(); }
  if (e.code === 'KeyN') pressNos();
});

// ---------------------------------------------------------------- loop
let last = performance.now(), spinVel = .25;
const drag = { active: false, x: 0 };
canvas.addEventListener('pointerdown', e => { if (R.phase === 'idle') { drag.active = true; drag.x = e.clientX; } });
addEventListener('pointerup', () => drag.active = false);
addEventListener('pointermove', e => { if (!drag.active) return; const dx = e.clientX - drag.x; drag.x = e.clientX; turntable.rotation.y += dx * .01; spinVel = dx * .3; });
function frameBody(now) {
  const dt = Math.min(0.25, (now - last) / 1000); last = now;
  oppView.root.visible = R.phase !== 'idle';
  if (R.phase !== 'idle' && R.sim) {
    if ((R.online || R.streetMode) && ['staging', 'countdown', 'running', 'waiting'].includes(R.phase)) netTick();
    if (R.phase === 'countdown' && !R.sim.launched && raceNow() > R.green + 10) pressLaunch();
    if (R.sim.launched && !R.sim.finished) {
      if (R.auto) R.sim.autoDrive(R.sim.spec.redline - 150, 999);
      R.sim.advance(dt); if (R.sim.finished) onPlayerFinished();
    }
    if (!R.online && R.ai && !R.ai.finished && raceNow() >= R.green + R.aiRt) {
      if (!R.ai.launched) R.ai.launch(); R.ai.autoDrive(R.aiShift, 0.5); R.ai.advance(dt * R.aiScale); R.oppDist = R.ai.dist;
      if (R.ai.finished && R.sim.finished) finishPractice();
    }
    R.oppShown = R.online ? R.oppShown + Math.sign(R.oppDist - R.oppShown) * Math.min(Math.abs(R.oppDist - R.oppShown), Math.max(5, Math.abs(R.oppDist - R.oppShown) * 6) * dt) : R.oppDist;
    const cruise = R.v0 ? Math.max(-45, (raceNow() - R.green) * R.v0) : 0;
    const pz = R.sim.launched ? R.pOff + R.sim.dist : cruise;
    const oz = R.ai ? (R.ai.launched ? (R.v0 ? R.aiRt * R.v0 : 0) + R.ai.dist : cruise) : (R.oppShown > 0 ? R.oppShown + (R.v0 ? .2 * R.v0 : 0) : cruise);
    playerView.set(pz, R.sim.launched ? R.sim.v : R.v0, dt); playerView.nos(R.sim.nosActive, dt);
    if (R.sim.launched && !R.sim.finished && (R.sim.slip || (!R.v0 && R.sim.t < .35))) emitSmoke(playerView.lane, pz - 1.4, R.sim.t < .35 ? 3 : 1);
    if (R.ai && R.ai.launched && !R.ai.finished && (R.ai.slip || (!R.v0 && R.ai.t < .35))) emitSmoke(oppView.lane, oz - 1.4, 1);
    oppView.set(oz, R.ai ? (R.ai.launched ? R.ai.v : R.v0) : 25, dt); oppView.nos(!!(R.ai && R.ai.nosActive), dt); soundTick();
    drawHud();
    R.camZ = pz;
    if (!R.musicCut && R.green && raceNow() > R.green - .35 && R.phase !== 'ready') { R.musicCut = true; musicLevel(0, .7); }
    const z = pz, sp = R.sim.launched ? R.sim.v : R.v0, shake = R.sim.launched && !R.sim.finished ? Math.min(.12, .02 + (R.sim.slip ? .06 : 0) + (R.sim.nosActive ? .05 : 0)) : 0;
    camera.position.lerp(new THREE.Vector3(-4.4, 2.5 + Math.min(1, sp / 60), z - 8 - Math.min(3, sp / 20)), 1 - Math.exp(-8 * dt));
    camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake;
    camera.fov += ((55 + Math.min(18, sp / 3)) - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix();
    camera.lookAt(-0.8, 0.9, z + 10);
    if (R.phase === 'ready') {   // intro: slow sweep around both cars on the line
      R.introT = (R.introT || 0) + dt; const a = -1.1 + R.introT * .32, r = 11;
      camera.position.set(Math.sin(a) * r, 2.4 + Math.sin(R.introT * .5) * .6, z + 3 + Math.cos(a) * r);
      camera.fov = 50; camera.updateProjectionMatrix(); camera.lookAt(0, .7, z + 1);
    } else if (R.phase === 'done' && R.won) {   // victory cam: orbit the winner
      R.doneT += dt; const lx = playerView.lane, side = Math.sign(lx) || -1, a = Math.min(.95, .2 + R.doneT * .18), r = 9;
      // swing from behind the winner out to its side, fireworks over the finish in the background
      camera.position.set(lx + side * Math.sin(a) * r * .38, 2.6 + Math.min(1.4, R.doneT * .35), z - Math.cos(a) * r);
      camera.fov = 58; camera.updateProjectionMatrix(); camera.lookAt(lx * .7, 2.1, z + 5);
    }
  } else {
    if (camera.fov !== 45) { camera.fov = 45; camera.updateProjectionMatrix(); }
    // showroom: turntable spins; drag to spin it yourself
    spinVel += ((drag.active ? 0 : 0.25) - spinVel) * Math.min(1, dt * 1.5);
    turntable.rotation.y += spinVel * dt;
    const narrow = innerWidth < 700;
    camera.position.set(narrow ? 0 : -1.5, narrow ? 8.8 : 2.9, narrow ? 16 : 9.5);
    camera.lookAt(narrow ? 0 : -3.4, narrow ? -3.6 : .7, 0);
  }
  renderFrame(dt, R.phase === 'idle');
}
// keep the loop alive even if one frame throws (a dead loop froze the START RACE button on some phones)
let frameErrs = 0;
canvas.addEventListener('webglcontextlost', () => { frameErrs = 99; if (SHG) R.status = 'Graphics hiccup — tap Forfeit to go back (no money lost)'; $('h-status').textContent = R.status; });
function frame(now) {
  requestAnimationFrame(frame);
  try { frameBody(now); frameErrs = 0; }
  catch (e) { console.error(e); if (++frameErrs === 30 && SHG) R.status = 'Graphics hiccup — tap Forfeit to go back (no money lost)'; }
}
// ---------------------------------------------------------------- tachometer
const T = { max: 8000, shift: 7000, ev: false, needle: null, leds: [], gear: null, mph: null };
const polar = (cx, cy, r, f) => { const a = (150 + 240 * f) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
function buildTach(spec) {
  T.ev = spec.ev; T.max = Math.ceil((spec.redline + (spec.ev ? 0 : 500)) / 1000) * 1000;
  T.shift = spec.ev ? Infinity : bestET(spec).shiftRpm;
  const C = 100, R = 88, red = spec.redline / T.max, step = T.max > 10000 ? 2000 : 1000;
  let ticks = '', labels = '';
  for (let v = 0; v <= T.max; v += step / 2) {
    const f = v / T.max, major = v % step === 0, [x1, y1] = polar(C, C, R - (major ? 14 : 8), f), [x2, y2] = polar(C, C, R - 2, f);
    ticks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${f >= red ? '#ff3344' : '#cfd3e0'}" stroke-width="${major ? 3 : 1.5}"/>`;
    if (major) { const [lx, ly] = polar(C, C, R - 27, f); labels += `<text x="${lx}" y="${ly + 5}" text-anchor="middle" class="tl">${v / 1000}</text>`; }
  }
  const [rx1, ry1] = polar(C, C, R - 5, red), [rx2, ry2] = polar(C, C, R - 5, 1);
  const leds = spec.ev ? '' : [0, 1, 2, 3, 4].map(i => `<circle id="led${i}" cx="${C - 32 + i * 16}" cy="${C - 46}" r="5" fill="#222"/>`).join('');
  $('tach').innerHTML = `<svg viewBox="0 0 200 200"><circle cx="${C}" cy="${C}" r="${R + 8}" fill="rgba(6,8,14,.82)" stroke="#2c3247" stroke-width="3"/>
    <path d="M${rx1} ${ry1} A${R - 5} ${R - 5} 0 0 1 ${rx2} ${ry2}" stroke="#ff3344" stroke-width="7" fill="none" opacity=".85"/>
    ${ticks}${labels}${leds}
    <text x="${C}" y="${C - 26}" text-anchor="middle" class="tl">x1000 RPM</text>
    <rect x="${C - 24}" y="${C + 14}" width="48" height="46" rx="8" fill="#0b0e18" stroke="#2c3247"/>
    <text x="${C}" y="${C + 52}" text-anchor="middle" class="gear" id="t-gear">1</text>
    <text x="${C}" y="${C + 80}" text-anchor="middle" class="tmph" id="t-mph">0</text>
    <g id="t-needle"><line x1="${C}" y1="${C}" x2="${C + R - 12}" y2="${C}" stroke="#ff3d8b" stroke-width="4" stroke-linecap="round"/></g>
    <circle cx="${C}" cy="${C}" r="7" fill="#1b2030" stroke="#ff3d8b" stroke-width="2"/></svg>`;
  buildStick(spec);
  T.needle = $('t-needle'); T.gear = $('t-gear'); T.mph = $('t-mph'); T.leds = [0, 1, 2, 3, 4].map(i => $('led' + i));
}
// stick shifter: H-pattern gate with a knob that sits in the current gear
const gatePos = (g, n) => { const cols = Math.ceil(n / 2), w = 72 / Math.max(1, cols - 1);
  return [cols === 1 ? 60 : 24 + Math.floor(g / 2) * w, g % 2 === 0 ? 30 : 92]; };
function buildStick(spec) {
  const n = spec.gears.length, cols = Math.ceil(n / 2); let gate = '', nums = '';
  const xs = [...Array(cols)].map((_, c) => gatePos(c * 2, n)[0]);
  gate += `<line x1="${xs[0]}" y1="60" x2="${xs[cols - 1]}" y2="60"/>`;
  for (let g = 0; g < n; g++) { const [x, y] = gatePos(g, n); gate += `<line x1="${x}" y1="60" x2="${x}" y2="${y}"/>`;
    nums += `<text x="${x}" y="${y < 60 ? y - 12 : y + 22}" text-anchor="middle" fill="#8f95a8" style="font:700 11px system-ui">${g + 1}</text>`; }
  $('p-shift').innerHTML = `<svg viewBox="0 0 120 128"><defs><radialGradient id="kn" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#ff7ab0"/><stop offset=".45" stop-color="#e01e6a"/><stop offset="1" stop-color="#5a0626"/></radialGradient>
    <linearGradient id="bt" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#2a2e3a"/><stop offset="1" stop-color="#0d0f15"/></linearGradient></defs>
    <rect x="2" y="4" width="116" height="120" rx="16" fill="url(#bt)" stroke="#3a4056" stroke-width="2"/>
    <g stroke="#05060a" stroke-width="9" stroke-linecap="round">${gate}</g><g stroke="#2c3142" stroke-width="2" stroke-linecap="round">${gate}</g>${nums}
    <g id="knob"><circle r="15" fill="#000" opacity=".4" cy="4"/><circle r="15" fill="url(#kn)" stroke="#ff9cc4" stroke-width="1.5"/><text y="5" text-anchor="middle" fill="#fff" style="font:900 italic 14px system-ui" id="knob-n">1</text></g></svg>`;
  S.stick = { n, gear: -1, knob: $('knob'), num: $('knob-n') };
}
function drawStick(s) {
  const k = S.stick; if (!k || s.spec.ev) return;
  const g = s.shifting ? -2 : s.gear, key = g + ':' + k.n; if (k.gear === key) return; k.gear = key;
  let [x, y] = s.shifting ? [gatePos(s.gear, k.n)[0], 60] : gatePos(s.gear, k.n);
  k.knob.setAttribute('transform', `translate(${x} ${y})`); k.num.textContent = s.shifting ? 'N' : String(s.gear + 1);
}
function drawTach(s, now) {
  drawStick(s);
  if (!T.needle) return;
  const f = Math.min(1.02, s.rpm / T.max), ang = 150 + 240 * f;
  T.needle.setAttribute('transform', `rotate(${ang} 100 100)`);
  T.gear.textContent = s.spec.ev ? 'D' : s.shifting ? '–' : String(s.gear + 1);
  T.mph.textContent = Math.round(s.mph) + ' MPH';
  if (!T.ev) {
    const flash = s.rpm >= T.shift && !s.shifting && s.gear < s.spec.gears.length - 1;
    const on = flash ? (Math.floor(now * 12) % 2 === 0) : false;
    T.leds.forEach((l, i) => {
      const th = T.shift - (1200 - i * 300), lit = flash ? on : s.rpm >= th;
      l.setAttribute('fill', !lit ? '#222' : flash ? '#4cc3ff' : i < 2 ? '#2fe07a' : i < 4 ? '#ffae1a' : '#ff3344');
    });
    $('tach').classList.toggle('shiftnow', flash);
  }
}

function drawHud() {
  const s = R.sim, t = raceNow(), ambers = ['countdown', 'running', 'waiting', 'done'].includes(R.phase) && t >= R.tree, green = ambers && t >= R.green;
  const red = s.launched && R.rt < 0;
  $('l-a1').classList.toggle('lit', ambers && !green); $('l-a2').classList.toggle('lit', ambers && !green);
  $('l-g').classList.toggle('lit', green && !red); $('l-r').classList.toggle('lit', red);
  setTree({ ambers: ambers && !green, green: green && !red, red });
  drawTach(s, performance.now() / 1000);
  $('g-prog').style.width = Math.min(100, s.dist / s.trackM * 100) + '%';
  $('g-oprog').style.width = Math.min(100, R.oppShown / s.trackM * 100) + '%';
  $('g-info').innerHTML = `${Math.round(s.dist)} / ${Math.round(s.trackM)} m${s.atLimiter ? ' · <b style="color:var(--red)">LIMITER</b>' : ''}${s.nosActive ? ' · <b style="color:var(--blue)">NITROUS</b>' : s.nosAvailable ? ' · NOS ready' : ''}`;
  $('h-status').textContent = R.status;
  $('h-back').textContent = SHG ? (R.phase === 'done' ? '⬅ BACK TO THE STREETS' : 'Forfeit') : R.phase === 'done' ? 'Back' : R.online ? 'Back out' : 'Quit';
  $('p-start').style.display = R.phase === 'ready' ? 'block' : 'none';
  document.querySelector('.pads').style.display = R.phase === 'ready' ? 'none' : 'grid';
  $('h-note').textContent = R.online && R.phase !== 'done' ? 'Backing out = 48h to return or forfeit' : '';
  $('p-shift').style.visibility = s.spec.ev ? 'hidden' : 'visible';
  $('p-nos').style.opacity = s.nosAvailable || s.nosActive ? 1 : .35;
}

// ---------------------------------------------------------------- boot
function shgBoot() {
  const n = k => Math.max(0, Math.min(3, parseInt(QS.get(k), 10) || 0)), col = (k, d) => /^#[0-9a-fA-F]{6}$/.test(QS.get(k) || '') ? QS.get(k) : d;
  const up = { engine: n('en'), turbo: n('tu'), nitrous: n('ni'), transmission: n('tr'), tires: n('ti'), weight: n('we') };
  const boss = String(QS.get('boss') || 'The Boss').slice(0, 24), stake = Math.max(0, parseInt(QS.get('stake'), 10) || 0);
  const pw = Math.max(1, Number(QS.get('pow')) || 1), k = Math.min(1, (pw - 1) / .7), crew = Math.min(.3, Math.max(0, Number(QS.get('crew')) || 0));
  const myDef = 'bandit_gt', aiDef = k < .34 ? 'brute_ss' : k < .67 ? 'reaper_srt' : 'mamba_v10', aiUp = {};
  for (let i = 0, t = Math.round(2 + k * 8); i < t; i++) { const sl = Slots.All[Math.floor(Math.random() * 6)]; if ((aiUp[sl] | 0) < 3) aiUp[sl] = (aiUp[sl] | 0) + 1; }
  startPractice(myDef, up, col('paint', '#D81E2C'), n('rims') > 5 ? 0 : (parseInt(QS.get('rims'), 10) || 0), aiDef, aiUp, QUARTER,
    { text: 'SHG', stripe: 1, stripe_color: col('gang', '#22A35A'), number: 0, rim_style: 4 }, null,
    { name: boss, paint: col('bcol', '#FF3D8B'), rims: 1, style: { rim_style: 4, stripe: 1, stripe_color: '#111111', number: 13 } }, 'drag');
  // boss speed scales with the city; your crew slows him down
  const me = bestET(build(myDef, up), QUARTER, 0).et, bo = bestET(build(aiDef, aiUp), QUARTER, 0).et;
  R.aiScale = bo / (me * (1.05 - .08 * k) * (1 + crew * .3));
  R.status = `🏁 ${boss} · ¼ mile · ${money(stake)} on the line${crew ? ` · crew +${Math.round(crew * 100)}%` : ''}\nPress START RACE when you're ready`;
}
(async () => {
  if (SHG) { S.online = false; $('ui').classList.add('hidden'); shgBoot(); requestAnimationFrame(frame); return; }
  S.online = true; render();
  if (await Auth.resume()) await refresh(); else render();
  requestAnimationFrame(frame);
})();
