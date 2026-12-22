import { CHARS, CHAR_IDS, MOVES, CMDS, BTNS, moveName } from './data.js?v=bf253339';
import { newMatch } from './sim.js?v=bf253339';
import { Renderer, THEME_IDS } from './render.js?v=bf253339';
import { Input } from './input.js?v=bf253339';
import { AI } from './ai.js?v=bf253339';
import { Net, LocalSession, NetSession } from './net.js?v=bf253339';
import { initAudio, sfx, toggleMusic, isMusicOn, announce } from './audio.js?v=bf253339';
import { loadModels } from './models.js?v=bf253339';

const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const STEP = 1000 / 60;
const ARENA_NAMES = { gece: 'Gece Çatısı', gunbatimi: 'Gün Batımı' };

const R = new Renderer($('gl'));
const input = new Input($('controls'));
document.body.classList.toggle('desk', !touch); // bilgisayar: joystick yerine yön tuşları ve klavye harfleri
const net = new Net();

const app = {
  screen: 'loading', mode: null, diff: 'normal', my: 'bora', opp: '', arena: 'gece',
  session: null, view: 0, paused: false, preview: null,
  host: false, meReady: false, oppReady: false, mid: 0, meAgain: false, oppAgain: false,
  seen: new Map(), lastHp: [0, 0], ai: null, rotateSkip: false, resultShown: false,
};

// ---------- ekranlar ----------
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id);
  app.screen = id;
}
function toast(t, ms = 2200) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => el.classList.remove('on'), ms); }
function inFight(on) {
  $('hud').classList.toggle('hidden', !on);
  $('controls').classList.toggle('hidden', !on);
  input.enabled = on;
  checkRotate();
}

document.addEventListener('click', e => {
  initAudio();
  const go = e.target.closest('[data-go]')?.dataset.go;
  if (!go) return;
  sfx('ui');
  if (go === 'train') { app.mode = 'train'; openCharsel(); return; }
  if (go === 'online') msg('');
  if (go === 'menu') leaveOnline();
  show(go);
});
for (const b of document.querySelectorAll('[data-diff]')) b.addEventListener('click', () => { app.diff = b.dataset.diff; app.mode = 'cpu'; openCharsel(); });

$('musicBtn').addEventListener('click', () => { initAudio(); const on = toggleMusic(); $('musicBtn').classList.toggle('off', !on); });
$('fsBtn').addEventListener('click', () => goFull());
function goFull() {
  const el = document.documentElement;
  if (!document.fullscreenElement && el.requestFullscreen) {
    el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch(() => { });
  }
}

// ---------- karakter seçimi ----------
const LETTER = { bora: 'B', yildiz: 'Y', demir: 'D', kartal: 'K' };
const hex = n => '#' + n.toString(16).padStart(6, '0');

function openCharsel() {
  app.meReady = false; app.oppReady = app.mode === 'online' ? app.oppReady && false : false;
  if (app.mode !== 'online') app.opp = '';
  $('selTitle').textContent = app.mode === 'online' ? 'Dövüşçünü seç' : app.mode === 'train' ? 'Antrenman: dövüşçünü seç' : 'Dövüşçünü seç (' + app.diff + ')';
  show('charsel');
  renderCharsel();
}

function renderCharsel() {
  const ro = $('roster');
  ro.innerHTML = CHAR_IDS.map(id => {
    const c = CHARS[id];
    const opp = app.mode === 'online' && app.opp === id;
    return `<button class="pc ${app.my === id ? 'sel' : ''}" data-c="${id}" data-l="${LETTER[id]}" style="--c1:linear-gradient(150deg, ${hex(c.col.shirt)}, ${hex(c.col.pants)})">
      ${opp ? '<span class="opp-tag">RAKİP</span>' : ''}<b>${c.name}</b><small>${c.title}</small></button>`;
  }).join('');
  for (const b of ro.querySelectorAll('.pc')) b.addEventListener('click', () => pickChar(b.dataset.c));
  const c = CHARS[app.my];
  const st = [['Güç', c.stats.guc], ['Hız', c.stats.hiz], ['Kombo', c.stats.kombo], ['Can', c.stats.can]];
  $('charInfo').innerHTML = `<div class="nm">${c.name}</div><div class="tt">${c.title}</div>
    ${st.map(([n, v]) => `<div class="stat"><span>${n}</span><i style="--v:${v * 20}%"></i></div>`).join('')}
    <div class="sp">${c.special}</div>`;
  const ap = $('arenaPick');
  const canPick = app.mode !== 'online' || app.host;
  ap.innerHTML = canPick
    ? THEME_IDS.map(a => `<button data-a="${a}" class="${app.arena === a ? 'on' : ''}">${ARENA_NAMES[a]}</button>`).join('')
    : `<span class="opp">Arena: ${ARENA_NAMES[app.arena]}</span>`;
  for (const b of ap.querySelectorAll('button')) b.addEventListener('click', () => {
    app.arena = b.dataset.a; R.setArena(app.arena); sfx('ui');
    if (app.mode === 'online') net.send({ t: 'arena', a: app.arena });
    renderCharsel();
  });
  R.setArena(app.arena);
  let os = '';
  if (app.mode === 'online') os = !app.opp ? 'Rakip seçiyor…' : app.oppReady ? `Rakip hazır: ${CHARS[app.opp].name}` : `Rakip bakıyor: ${CHARS[app.opp].name}`;
  else if (app.mode === 'cpu') os = 'Rakip rastgele seçilecek';
  else os = 'Kukla: Bora';
  $('oppStatus').textContent = os;
  $('readyBtn').textContent = app.meReady ? 'Bekleniyor…' : app.mode === 'online' ? 'Hazır' : 'Dövüş!';
  $('readyBtn').disabled = app.meReady;
  const oppId = app.opp || (app.mode === 'train' ? 'bora' : CHAR_IDS[(CHAR_IDS.indexOf(app.my) + 2) % CHAR_IDS.length]);
  app.preview = newMatch(app.my, oppId);
  const pf = app.preview.p[0];
  pf.x = 0; pf.z = 0; pf.fx = .35; pf.fz = .94;
  pf.st = 'win'; pf.sf = 20;
}

function pickChar(id) {
  if (app.meReady) return;
  app.my = id; sfx('select');
  if (app.mode === 'online') net.send({ t: 'pick', c: id, r: false });
  renderCharsel();
}

$('readyBtn').addEventListener('click', () => {
  initAudio(); sfx('select');
  if (touch) goFull();
  if (app.mode === 'online') {
    app.meReady = true;
    net.send({ t: 'pick', c: app.my, r: true });
    renderCharsel();
    maybeStart();
    return;
  }
  const others = CHAR_IDS.filter(c => c !== app.my);
  const opp = app.mode === 'train' ? 'bora' : others[Math.random() * others.length | 0];
  startMatch(app.my, opp, app.arena, app.mode);
});
$('selBack').addEventListener('click', () => {
  if (app.mode === 'online') { leaveOnline(); show('online'); }
  else show(app.mode === 'cpu' ? 'cpu' : 'menu');
});

// ---------- maç ----------
function startMatch(c0, c1, arena, mode, local = 0, ping = 0) {
  app.mode = mode; app.view = local; app.paused = false; app.resultShown = false;
  app.meAgain = false; app.oppAgain = false;
  app.arena = arena; R.setArena(arena);
  const S = newMatch(c0, c1, { training: mode === 'train' });
  if (mode === 'online') {
    app.session = new NetSession(S, local, net, ping);
    app.session.mid = app.mid;
  } else {
    app.ai = mode === 'train' ? new AI('normal', 'stand') : new AI(app.diff);
    app.session = new LocalSession(S, app.ai);
  }
  app.seen.clear();
  const me = S.p[local], op = S.p[1 - local];
  $('n0').textContent = CHARS[me.cid].name; $('n1').textContent = CHARS[op.cid].name;
  $('trainBar').classList.toggle('hidden', mode !== 'train');
  for (const b of document.querySelectorAll('[data-dummy]')) b.classList.toggle('on', b.dataset.dummy === 'stand');
  $('netInfo').textContent = '';
  app.lastHp = [me.maxhp, op.maxhp];
  show('none');
  inFight(true);
  if (mode === 'train') banner('ANTRENMAN', 'Süre yok, can yenilenir');
}

for (const b of document.querySelectorAll('[data-dummy]')) b.addEventListener('click', () => {
  if (!app.ai) return;
  const d = b.dataset.dummy;
  app.ai.dummy = d === 'cpu' ? '' : d;
  for (const x of document.querySelectorAll('[data-dummy]')) x.classList.toggle('on', x === b);
});

function endMatchUi() {
  inFight(false);
  app.session = null;
}

$('pauseBtn').addEventListener('click', () => {
  if (app.mode !== 'online') app.paused = true;
  input.enabled = false;
  show('pause');
  if (app.mode === 'online') toast('Çevrimiçi maçta oyun durmaz');
});
$('resumeBtn').addEventListener('click', () => { app.paused = false; show('none'); input.enabled = true; });
$('quitBtn').addEventListener('click', () => { endMatchUi(); leaveOnline(); show('menu'); });
$('moves2Btn').addEventListener('click', () => { renderMoves(); show('help'); helpReturn = true; });
let helpReturn = false;
document.querySelector('#help .back').addEventListener('click', e => {
  if (helpReturn && app.session) { e.stopImmediatePropagation(); helpReturn = false; show('pause'); }
}, true);

$('againBtn').addEventListener('click', () => {
  sfx('select');
  if (app.mode === 'online') {
    app.meAgain = true; net.send({ t: 'again' });
    $('againMsg').textContent = app.oppAgain ? '' : 'Rakibin cevabı bekleniyor…';
    maybeRematch();
  } else {
    const S = app.session?.S || app.lastS;
    startMatch(S.p[0].cid, S.p[1].cid, app.arena, app.mode);
  }
});
$('charBtn').addEventListener('click', () => {
  if (app.mode === 'online') { net.send({ t: 'charsel' }); app.oppReady = false; }
  endMatchUi(); openCharsel();
});
$('menuBtn').addEventListener('click', () => { endMatchUi(); leaveOnline(); show('menu'); });

function showResult(S) {
  app.resultShown = true;
  app.lastS = S;
  const w = S.mwin;
  const wname = CHARS[S.p[w].cid].name.toLocaleUpperCase('tr');
  if (app.mode === 'online') {
    $('winText').textContent = w === app.view ? 'KAZANDIN!' : 'KAYBETTİN';
    $('winSub').textContent = `${wname} maçı ${S.p[w].wins}-${S.p[1 - w].wins} aldı`;
  } else {
    $('winText').textContent = app.mode === 'cpu' ? (w === 0 ? 'KAZANDIN!' : 'KAYBETTİN') : wname + ' KAZANDI';
    $('winSub').textContent = `${wname} maçı ${S.p[w].wins}-${S.p[1 - w].wins} aldı`;
  }
  $('againMsg').textContent = '';
  input.enabled = false;
  $('controls').classList.add('hidden');
  show('result');
}

// ---------- çevrimiçi ----------
const SURUM = document.querySelector('meta[name="surum"]')?.content || 'dev';
// Ana ekrandan açılıp günlerce açık kalan eski sürüm yeni sürümle eşleşemez: önce sürüme bak, gerekirse kendini yenile.
async function freshVersion(code = '') {
  if (SURUM === 'dev') return true;
  try {
    const stop = new AbortController(); setTimeout(() => stop.abort(), 2500);
    const { v } = await (await fetch('surum.json?t=' + Date.now(), { cache: 'no-store', signal: stop.signal })).json();
    if (!v || v === SURUM || sessionStorage.getItem('agSurum') === v) return true;
    sessionStorage.setItem('agSurum', v);
    location.replace(location.pathname + '?' + (code ? 'oda=' + code + '&' : '') + 'y=' + v);
    return false;
  } catch { return true; }
}
// Telefon arka plandaki sayfayı kapatırsa davet linki ölmesin: oda aynı kodla yeniden açılır.
const ODA_OMUR = 15 * 60e3;
const saveRoom = code => { try { sessionStorage.setItem('agOda', JSON.stringify({ c: code, t: Date.now() })); } catch { } };
const dropRoom = () => { try { sessionStorage.removeItem('agOda'); } catch { } };
const savedRoom = () => { try { const o = JSON.parse(sessionStorage.getItem('agOda')); return o && Date.now() - o.t < ODA_OMUR ? o : null; } catch { return null; } };

const msg = t => { $('netMsg').textContent = t; };
function joining(on) { app.joining = on; $('joinBtn').textContent = on ? 'Vazgeç' : 'Katıl'; $('codeIn').disabled = on; }

const netCb = {
  open: code => {
    saveRoom(code);
    $('hostBox').classList.remove('hidden');
    $('codeOut').textContent = code;
    msg('');
    $('hostBtn').disabled = true;
  },
  status: msg,
  connected: () => {
    if (app.session) endMatchUi();
    sfx('select'); toast('Bağlandı!');
    joining(false);
    app.mode = 'online'; app.opp = ''; app.oppReady = false; app.meReady = false; app.oppAgain = app.meAgain = false;
    net.send({ t: 'pick', c: app.my, r: false });
    if (app.host) net.send({ t: 'arena', a: app.arena });
    openCharsel();
  },
  error: t => { msg(t); $('hostBtn').disabled = false; joining(false); },
  closed: () => {
    if (app.mode !== 'online') return;
    endMatchUi();
    show('online');
    joining(false);
    msg(app.host ? 'Bağlantı koptu. Odan hâlâ açık: arkadaşın aynı linkle geri gelebilir.' : 'Bağlantı koptu. Geri dönmek için Katıl\'a bas.');
    $('hostBox').classList.toggle('hidden', !app.host); $('hostBtn').disabled = app.host;
    app.mode = null;
  },
};

net.onmsg = m => {
  const okChar = c => CHAR_IDS.includes(c), okArena = a => THEME_IDS.includes(a);
  switch (m.t) {
    case 'pick': if (!okChar(m.c)) break; app.opp = m.c; app.oppReady = !!m.r; if (app.screen === 'charsel') renderCharsel(); maybeStart(); break;
    case 'arena': if (!okArena(m.a)) break; app.arena = m.a; if (app.screen === 'charsel') renderCharsel(); break;
    case 'start': if (app.host || !okChar(m.c0) || !okChar(m.c1) || !okArena(m.a)) break; app.mid = m.m; app.arena = m.a; startMatch(m.c0, m.c1, m.a, 'online', 1, +m.p || 0); break;
    case 'i': if (app.session instanceof NetSession && m.m === app.session.mid && Array.isArray(m.d)) app.session.onInputs(m); break;
    case 'h': if (app.session instanceof NetSession && m.m === app.session.mid) app.session.onHash(m); break;
    case 'again': app.oppAgain = true; if (!app.meAgain) $('againMsg').textContent = 'Rakip rövanş istiyor!'; maybeRematch(); break;
    case 'charsel': app.oppReady = false; app.meReady = false; endMatchUi(); openCharsel(); toast('Rakip karakter değiştiriyor'); break;
  }
};

function maybeStart() {
  if (app.mode !== 'online' || !app.host || !app.meReady || !app.oppReady || app.screen !== 'charsel') return;
  app.mid++;
  const p = Math.round(net.ping);
  net.send({ t: 'start', c0: app.my, c1: app.opp, a: app.arena, m: app.mid, p });
  startMatch(app.my, app.opp, app.arena, 'online', 0, p);
}
function maybeRematch() {
  if (!app.meAgain || !app.oppAgain || !app.host) return;
  const S = app.lastS;
  app.mid++;
  const p = Math.round(net.ping);
  net.send({ t: 'start', c0: S.p[0].cid, c1: S.p[1].cid, a: app.arena, m: app.mid, p });
  startMatch(S.p[0].cid, S.p[1].cid, app.arena, 'online', 0, p);
}
function leaveOnline() {
  if (net.role) net.destroy();
  dropRoom(); joining(false);
  $('hostBox').classList.add('hidden'); $('hostBtn').disabled = false;
  if (app.mode === 'online') app.mode = null;
}

const inviteLink = () => location.origin + location.pathname + '?oda=' + net.code;
async function hostRoom(keep = '') {
  joining(false);
  app.host = true; $('hostBtn').disabled = true; msg('Oda açılıyor…');
  if (!keep) { saveRoom(''); if (!await freshVersion()) return; if (!app.host || app.screen !== 'online') return; }
  net.host(netCb, keep);
}
async function joinRoom(code) {
  if (net.role) net.destroy();
  dropRoom(); $('hostBox').classList.add('hidden'); $('hostBtn').disabled = false;
  app.host = false; joining(true); msg('Bağlanılıyor…');
  if (!await freshVersion(code)) return;
  if (!app.joining || app.screen !== 'online') { joining(false); return; }
  net.join(code, netCb);
}
$('hostBtn').addEventListener('click', () => hostRoom());
$('joinBtn').addEventListener('click', () => {
  if (app.joining) { net.destroy(); joining(false); msg(''); return; }
  const code = $('codeIn').value.trim().toUpperCase();
  if (code.length !== 4) { msg('4 harfli kodu yaz.'); return; }
  joinRoom(code);
});
// Linki atmak için WhatsApp'a geçince telefon bağlantıyı uyutur: dönünce hemen toparla.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); if (net.role === 'host') saveRoom(net.code); return; }
  if (Date.now() - hiddenAt > 1500) net.wake();
  if (app.screen === 'menu') freshVersion();
});
addEventListener('pageshow', e => { if (e.persisted) net.wake(); });
addEventListener('online', () => net.wake());
addEventListener('pagehide', () => net.send({ t: '_bye' }));
$('codeIn').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
$('codeIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
$('copyBtn').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(inviteLink()); toast('Davet linki kopyalandı'); }
  catch { toast('Kod: ' + net.code); }
});
$('shareBtn').addEventListener('click', async () => {
  const data = { title: 'Arena Gecesi', text: `Arena Gecesi'nde kapışalım! Oda kodu: ${net.code}`, url: inviteLink() };
  if (navigator.share) { try { await navigator.share(data); } catch { } }
  else { try { await navigator.clipboard.writeText(data.text + ' ' + data.url); toast('Davet kopyalandı'); } catch { toast('Kod: ' + net.code); } }
});

// ---------- hareket listesi ----------
const SYM = { n: '', f: '→ ', b: '← ', d: '↓ ' };
const BN = { LP: 'Y1', RP: 'Y2', LK: 'T1', RK: 'T2' };
let mlChar = 'bora';
function renderMoves() {
  if (CHARS[app.my]) mlChar = app.my;
  const cmd = CMDS[mlChar], ms = MOVES[mlChar];
  const rows = [];
  for (const [b] of BTNS) for (const d of ['n', 'f', 'b', 'd']) {
    const id = cmd[b][d];
    if (d !== 'n' && id === cmd[b].n) continue;
    if (rows.some(r => r.id === id)) continue;
    rows.push({ id, k: SYM[d] + BN[b] });
  }
  const chains = [];
  const walk = (id, path) => {
    const m = ms[id];
    if (!m.next) { if (path.length > 1) chains.push(path); return; }
    for (const k in m.next) walk(m.next[k], [...path, BN[k]]);
  };
  for (const r of rows) if (ms[r.id].next) walk(r.id, [r.k.trim()]);
  const heights = { h: 'yüksek', m: 'orta', l: 'alçak', t: 'tutuş' };
  $('moveList').innerHTML = `<div class="mlh">${CHAR_IDS.map(c => `<button data-ml="${c}" class="${c === mlChar ? 'on' : ''}">${CHARS[c].name}</button>`).join('')}</div>
    <div class="ml">${rows.map(r => `<span>${moveName(mlChar, r.id)} <small>(${heights[ms[r.id].h]})</small></span><span>${r.k}</span>`).join('')}
    <span>Zıplama</span><span>↑ basılı tut (→ / ← ile yönlü)</span>
    <span>${moveName(mlChar, 'jumpPunch')} <small>(orta)</small></span><span>havada Y1 / Y2</span>
    <span>${moveName(mlChar, 'jumpKick')} <small>(orta)</small></span><span>havada T1 / T2</span>
    <span>Tutuş</span><span>TUT</span><span>Öfke saldırısı (az canla)</span><span>ÖFKE</span>
    ${chains.map(c => `<span>Kombo</span><span>${c.join(' → ')}</span>`).join('')}</div>`;
  for (const b of $('moveList').querySelectorAll('[data-ml]')) b.addEventListener('click', () => { mlChar = b.dataset.ml; const keep = app.my; app.my = mlChar; renderMoves(); app.my = keep; });
}
document.querySelector('[data-go="help"]').addEventListener('click', () => { helpReturn = false; renderMoves(); });

// ---------- HUD ----------
let bannerT = 0;
function banner(text, sub = '', ko = false) {
  const b = $('banner');
  b.className = ''; void b.offsetWidth;
  b.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
  b.className = 'go' + (ko ? ' ko' : '');
  bannerT = performance.now();
  clearTimeout(banner.h); banner.h = setTimeout(() => { b.className = ''; }, 1500);
}
function pop(text) { const p = $('pop'); p.className = ''; void p.offsetWidth; p.textContent = text; p.className = 'go'; clearTimeout(pop.h); pop.h = setTimeout(() => { p.className = ''; }, 800); }

function updateHud(S) {
  const L = S.p[app.view], Rr = S.p[1 - app.view];
  [L, Rr].forEach((f, k) => {
    const pct = Math.max(0, f.hp / f.maxhp * 100);
    $('h' + k).style.width = pct + '%';
    if (pct > app.lastHp[k] || S.phase === 'intro') $('t' + k).style.width = pct + '%';
    else if (f.st !== 'hit' && f.st !== 'air' || pct <= 0) $('t' + k).style.width = pct + '%';
    app.lastHp[k] = pct;
    $('h' + k).parentElement.classList.toggle('low', pct < 30);
    const w = $('w' + k);
    const html = `<b class="${f.wins >= 1 ? 'on' : ''}"></b><b class="${f.wins >= 2 ? 'on' : ''}"></b>`;
    if (w.innerHTML !== html) w.innerHTML = html;
    $('r' + k).classList.toggle('on', f.rage && !f.rageUsed);
    const c = $('c' + k);
    if (f.combo >= 2 && f.comboT > 0) { c.innerHTML = `${f.combo} VURUŞ<small>${f.cdmg} hasar</small>`; c.classList.add('on'); }
    else c.classList.remove('on');
  });
  const t = $('timer');
  t.textContent = S.training ? '∞' : Math.ceil(S.timer / 60);
  t.classList.toggle('warn', !S.training && S.timer < 600);
  $('rageBtn').classList.toggle('on', L.rage && !L.rageUsed && S.phase === 'fight');
  if (app.mode === 'online' && app.session) {
    const s = app.session, ping = Math.round(net.ping);
    const el = $('netInfo');
    if (s.desync) { el.textContent = 'Senkron hatası: rövanş önerilir'; el.classList.add('bad'); }
    else if (s.stalled > 20) { el.textContent = 'Rakip bekleniyor…'; el.classList.add('bad'); }
    else { el.textContent = ping ? `${ping} ms` : ''; el.classList.toggle('bad', ping > 160); }
  }
}

function nameOf(S, i) { return CHARS[S.p[i].cid].name.toLocaleUpperCase('tr'); }

function handleEvents(sess) {
  const S = sess.S;
  for (const e of sess.events) {
    const key = `${e.f}|${e.t}|${e.i}|${e.d}`;
    if (app.seen.has(key)) continue;
    app.seen.set(key, e.f);
    R.onEvent(e, S, app.view);
    switch (e.t) {
      case 'round': banner(e.final ? 'SON RAUND' : 'RAUND ' + e.n); sfx('bell'); announce(e.final ? 'Son raund' : 'Raund ' + (['', 'bir', 'iki', 'üç', 'dört', 'beş'][e.n] || e.n)); break;
      case 'fight': banner('DÖVÜŞ!'); announce('Dövüş!'); break;
      case 'hit':
        sfx('hit', e);
        if (e.ch) pop('KONTRA!');
        if (e.d === app.view && navigator.vibrate && touch) try { navigator.vibrate(e.heavy ? 40 : 18); } catch { }
        break;
      case 'block': sfx('block'); break;
      case 'swing': sfx('swing', e); break;
      case 'land': sfx('land'); break;
      case 'grab': sfx('grab'); break;
      case 'tech': sfx('tech'); pop('KURTULDU!'); break;
      case 'step': sfx('step'); break;
      case 'jump': sfx('jump'); break;
      case 'jland': sfx('jland'); break;
      case 'armor': sfx('armor'); break;
      case 'rage': sfx('rage'); if (e.i === app.view) pop('ÖFKE HAZIR!'); break;
      case 'rageart': sfx('rageart'); break;
      case 'ko': sfx('ko'); banner('K.O.', '', true); announce('Nakavt!'); break;
      case 'timeup': banner('SÜRE DOLDU'); break;
      case 'roundwin': if (e.w >= 0) banner(nameOf(S, e.w), 'raundu aldı'); else banner('BERABERE'); break;
      case 'matchend': setTimeout(() => { if (app.session && app.session.S.phase === 'end') showResult(app.session.S); }, 1600); break;
    }
  }
  sess.events.length = 0;
  if (app.seen.size > 600) { const lim = S.frame - 300; for (const [k, f] of app.seen) if (f < lim) app.seen.delete(k); }
}

// ---------- döngü ----------
let acc = 0, last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = now - last; last = now;
  if (dt > 250) dt = 250;
  const sess = app.session;
  document.body.classList.toggle('fighting', !!(sess && input.enabled));
  if (sess && !app.paused) {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) { acc -= STEP; n++; if (sess.tick(input.bits())) input.used(); }
    if (n === 5) acc = 0;
    handleEvents(sess);
    updateHud(sess.S);
  } else acc = 0;
  const S = sess ? sess.S : (app.screen === 'charsel' ? app.preview : null);
  R.draw(S, sess ? app.view : 0, dt / 1000, sess ? 'fight' : 'preview');
}

// ---------- döndür uyarısı ----------
function checkRotate() {
  const need = touch && input.enabled && innerHeight > innerWidth && !app.rotateSkip;
  $('rotate').style.display = need ? 'flex' : 'none';
}
addEventListener('resize', checkRotate);
$('rotateSkip').addEventListener('click', () => { app.rotateSkip = true; checkRotate(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && app.session && app.mode !== 'online') { app.paused = true; input.enabled = false; show('pause'); } });

// ---------- telefonda yanlışlıkla yakınlaşmayı engelle ----------
// iOS Safari "user-scalable=no" ayarını yok sayar; hızlı art arda dokunuşlar çift dokunma yakınlaştırması sayılır.
{
  let lastTouch = 0;
  const typing = e => e.target.closest && e.target.closest('input, textarea');
  document.addEventListener('touchend', e => {
    const now = e.timeStamp;
    if (now - lastTouch < 400 && !typing(e) && document.body.classList.contains('fighting')) e.preventDefault();
    lastTouch = now;
  }, { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e.scale !== undefined && e.scale !== 1)) e.preventDefault(); }, { passive: false });
  for (const g of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(g, e => e.preventDefault(), { passive: false });
  document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
  // Ctrl + tekerlek / iki parmak (dokunmatik yüzey) yakınlaşması
  addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
}

// ---------- başlat ----------
try {
  await loadModels(CHAR_IDS, k => { $('loading').querySelector('p').textContent = `Dövüşçüler hazırlanıyor… %${Math.round(k * 100)}`; });
} catch (e) { window.__report && window.__report('Model yükleme: ' + (e && e.message || e)); }
try { $('musicBtn').classList.toggle('off', !isMusicOn()); } catch (e) { }
let room = null;
try { room = new URLSearchParams(location.search).get('oda'); } catch (e) { }
room = (room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
const kept = savedRoom();
if (room.length === 4) { show('online'); $('codeIn').value = room; joinRoom(room); } // davet linki: kendiliğinden katıl
else if (kept) { show('online'); hostRoom(kept.c); }
else { show('menu'); freshVersion(); }
window.__booted = true;
requestAnimationFrame(frame);
window.__app = app; window.__R = R; window.__in = input; window.__net = net;
