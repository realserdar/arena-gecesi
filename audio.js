// Tüm sesler koddan üretilir (dosya yok): vuruş, blok, savrulma, nakavt ve arka plan ritmi.
let ctx = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
let musicOn = true, musicTimer = null, nextBeat = 0, beatIdx = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = .8;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = .22; musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  try { const s = localStorage.getItem('ag_music'); if (s === '0') musicOn = false; } catch { }
  if (musicOn) startMusic();
}

function noise(t, dur, type, freq, q, gain, dest = sfxBus, f2) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(freq, t); flt.Q.value = q;
  if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  src.connect(flt); flt.connect(g); g.connect(dest);
  src.start(t, Math.random() * .5); src.stop(t + dur + .02);
}
function tone(t, dur, type, f1, f2, gain, dest = sfxBus) {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f1, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + .02);
}

export function sfx(type, o = {}) {
  if (!ctx) return;
  const t = ctx.currentTime;
  switch (type) {
    case 'hit':
      if (o.heavy) {
        tone(t, .22, 'sine', 160, 40, .9); noise(t, .18, 'lowpass', 2400, 1, .8, sfxBus, 300); noise(t, .06, 'highpass', 3000, 1, .35);
      } else {
        tone(t, .12, 'sine', 220, 70, .6); noise(t, .1, 'bandpass', 1800, 1.2, .6, sfxBus, 500);
      }
      if (o.ch) tone(t, .25, 'square', 880, 440, .12);
      break;
    case 'block': noise(t, .07, 'highpass', 2500, 2, .5); tone(t, .06, 'triangle', 900, 600, .2); break;
    case 'swing': noise(t, o.heavy ? .2 : .13, 'bandpass', o.heavy ? 500 : 900, 2, o.heavy ? .32 : .2, sfxBus, o.heavy ? 1800 : 2600); break;
    case 'land': tone(t, .3, 'sine', 90, 35, .8); noise(t, .25, 'lowpass', 700, 1, .5); break;
    case 'grab': noise(t, .1, 'bandpass', 600, 1, .4); tone(t, .1, 'sine', 180, 120, .3); break;
    case 'tech': tone(t, .15, 'triangle', 1200, 2400, .25); noise(t, .1, 'highpass', 4000, 1, .3); break;
    case 'step': noise(t, .12, 'lowpass', 900, 1, .25); break;
    case 'jump': noise(t, .15, 'bandpass', 700, 1.5, .3, sfxBus, 1800); tone(t, .12, 'sine', 180, 320, .15); break;
    case 'jland': tone(t, .15, 'sine', 110, 50, .45); noise(t, .12, 'lowpass', 800, 1, .35); break;
    case 'ko':
      tone(t, 1.2, 'sine', 120, 28, 1); noise(t, .9, 'lowpass', 3000, .7, .9, sfxBus, 80);
      tone(t + .05, .6, 'sawtooth', 300, 60, .15);
      break;
    case 'rage': tone(t, .6, 'sawtooth', 80, 320, .2); noise(t, .6, 'bandpass', 300, 3, .3, sfxBus, 2000); break;
    case 'rageart': tone(t, .9, 'sawtooth', 60, 500, .25); tone(t, .9, 'square', 90, 700, .1); noise(t, .9, 'bandpass', 200, 2, .4, sfxBus, 4000); break;
    case 'bell': tone(t, 1.4, 'sine', 880, 870, .35); tone(t, 1.4, 'sine', 1320, 1310, .18); tone(t, 1.4, 'sine', 2210, 2200, .08); break;
    case 'ui': tone(t, .06, 'triangle', 660, 990, .2); break;
    case 'select': tone(t, .12, 'triangle', 520, 1040, .25); tone(t + .07, .15, 'triangle', 780, 1560, .2); break;
    case 'armor': tone(t, .15, 'square', 220, 180, .2); noise(t, .1, 'bandpass', 1200, 4, .4); break;
  }
}

// Basit davul + bas döngüsü (110 BPM)
const BPM = 110;
const BASS = [41.2, 41.2, 49, 41.2, 55, 41.2, 49, 36.7];
function scheduleBeat() {
  if (!ctx || !musicOn) return;
  const spb = 60 / BPM / 2;
  while (nextBeat < ctx.currentTime + .25) {
    const t = nextBeat, i = beatIdx % 16;
    if (i % 4 === 0 || i === 10) { tone(t, .25, 'sine', 140, 40, .9, musicBus); }
    if (i % 8 === 4) { noise(t, .18, 'bandpass', 1800, .8, .6, musicBus); tone(t, .08, 'triangle', 200, 150, .3, musicBus); }
    noise(t, .04, 'highpass', 7000, 1, i % 2 ? .15 : .25, musicBus);
    if (i % 2 === 0) {
      const f = BASS[(beatIdx >> 1) % 8] * (beatIdx % 64 >= 32 ? 1.19 : 1);
      tone(t, spb * 1.8, 'sawtooth', f * 2, f * 2, .18, musicBus);
      tone(t, spb * 1.8, 'square', f, f, .12, musicBus);
    }
    nextBeat += spb; beatIdx++;
  }
}
function startMusic() {
  if (!ctx || musicTimer) return;
  nextBeat = ctx.currentTime + .1;
  musicTimer = setInterval(scheduleBeat, 80);
}
function stopMusic() { clearInterval(musicTimer); musicTimer = null; }

export function toggleMusic() {
  musicOn = !musicOn;
  try { localStorage.setItem('ag_music', musicOn ? '1' : '0'); } catch { }
  if (musicOn) startMusic(); else stopMusic();
  return musicOn;
}
export const isMusicOn = () => musicOn;

// Sunucu sesi (tarayıcının konuşma sentezi, varsa Türkçe)
let voice = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  voice = vs.find(v => /^tr/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
export function announce(text) {
  if (!('speechSynthesis' in window) || !voice) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = 1.05; u.pitch = .7; u.volume = 1;
    speechSynthesis.speak(u);
  } catch { }
}
