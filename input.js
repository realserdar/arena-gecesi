// Dokunmatik joystick + tuşlar ve klavye. Kendi oyuncun ekranda hep soldadır:
// sağ = rakibe doğru (ileri), sol = geri, yukarı = yana adım (içe), aşağı = eğil (kısa dokunuş: yana adım dışa)
import { IN } from './data.js?v=bf253339';

const KEYS = {
  ArrowRight: IN.F, KeyD: IN.F, ArrowLeft: IN.B, KeyA: IN.B, ArrowUp: IN.U, KeyW: IN.U, ArrowDown: IN.D, KeyS: IN.D,
  KeyU: IN.LP, KeyI: IN.RP, KeyJ: IN.LK, KeyK: IN.RK, KeyO: IN.TH, KeyL: IN.TH, KeyP: IN.RA, Space: IN.RA,
};

export class Input {
  constructor(root) {
    this.keys = 0; this.touchDir = 0; this.touchBtn = 0;
    this.tap = 0; // iki oyun adımı arasında basılıp bırakılan tuşlar kaybolmasın diye bekletilir
    this.stickId = null; this.btnPointers = new Map();
    this.enabled = false;
    addEventListener('keydown', e => {
      const b = KEYS[e.code]; if (!b) return;
      if (this.enabled) { e.preventDefault(); document.body.classList.add('desk'); } // klavye kullanılıyor: tuş harflerini göster
      if (this.enabled && !e.repeat) this.tap |= b;
      this.keys |= b; this.lit();
    });
    addEventListener('keyup', e => { const b = KEYS[e.code]; if (b) { this.keys &= ~b; this.lit(); } });
    addEventListener('blur', () => { this.keys = 0; this.touchDir = 0; this.touchBtn = 0; this.tap = 0; this.lit(); });
    // dokunmatik ekranlı bilgisayar: parmakla dokununca joystick'e dön
    addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.remove('desk'); }, true);
    this.btnEls = [...root.querySelectorAll('[data-bit]')].map(el => [el, IN[el.dataset.bit]]);
    this.build(root);
  }

  build(root) {
    const pad = root.querySelector('#stickZone');
    const base = root.querySelector('#stickBase'), knob = root.querySelector('#stickKnob');
    this.base = base; this.knob = knob;
    let ox = 0, oy = 0;
    const R = 56;
    const setDir = (dx, dy) => {
      const d = Math.hypot(dx, dy);
      let b = 0;
      if (d > 16) {
        const nx = dx / d, ny = dy / d;
        if (nx > .42) b |= IN.F; else if (nx < -.42) b |= IN.B;
        if (ny < -.5) b |= IN.U; else if (ny > .5) b |= IN.D;
      }
      this.touchDir = b;
      const k = Math.min(d, R) / (d || 1);
      knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    };
    pad.addEventListener('pointerdown', e => {
      if (this.stickId !== null) return;
      e.preventDefault();
      this.stickId = e.pointerId; try { pad.setPointerCapture(e.pointerId); } catch { }
      const r = pad.getBoundingClientRect();
      ox = e.clientX; oy = e.clientY;
      base.style.left = (ox - r.left) + 'px'; base.style.top = (oy - r.top) + 'px';
      base.classList.add('on');
      setDir(0, 0);
    });
    pad.addEventListener('pointermove', e => {
      if (e.pointerId !== this.stickId) return;
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      if (d > R * 1.6) { // taban parmağı takip eder
        const k = (d - R * 1.6) / d; ox += dx * k; oy += dy * k; dx = e.clientX - ox; dy = e.clientY - oy;
        const r = pad.getBoundingClientRect();
        base.style.left = (ox - r.left) + 'px'; base.style.top = (oy - r.top) + 'px';
      }
      setDir(dx, dy);
    });
    const end = e => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null; this.touchDir = 0;
      knob.style.transform = ''; base.classList.remove('on');
    };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);

    for (const el of root.querySelectorAll('[data-bit]')) {
      const bit = IN[el.dataset.bit];
      el.addEventListener('pointerdown', e => {
        e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { }
        if (this.enabled) this.tap |= bit;
        this.btnPointers.set(e.pointerId, bit); this.recalc(); el.classList.add('down');
        if (navigator.vibrate) try { navigator.vibrate(8); } catch { }
      });
      const up = e => { if (this.btnPointers.delete(e.pointerId)) { this.recalc(); el.classList.remove('down'); } };
      el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    }
    root.addEventListener('contextmenu', e => e.preventDefault());
  }

  // basılı klavye tuşlarının ekrandaki karşılığını yak
  lit() { for (const [el, b] of this.btnEls) el.classList.toggle('key', !!(this.keys & b)); }
  recalc() { let b = 0; for (const v of this.btnPointers.values()) b |= v; this.touchBtn = b; }
  bits() { if (!this.enabled) { this.tap = 0; return 0; } return this.keys | this.touchDir | this.touchBtn | this.tap; }
  used() { this.tap = 0; } // oyun bu girdiyi gerçekten işledi
}
