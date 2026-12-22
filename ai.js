// Bilgisayar rakip. Simülasyonun dışında çalışır, sadece girdi üretir.
import { IN, MOVES, inputFor } from './data.js?v=bf253339';

const LEVELS = {
  kolay: { react: 26, block: .25, low: .1, punish: .15, agg: .025, juggle: .3, step: .05, throwTech: .1 },
  normal: { react: 16, block: .55, low: .35, punish: .55, agg: .05, juggle: .7, step: .15, throwTech: .35 },
  zor: { react: 10, block: .82, low: .65, punish: .9, agg: .07, juggle: 1, step: .3, throwTech: .6 },
};

const R = Math.random;

export class AI {
  constructor(level = 'normal', dummy = '') {
    this.L = LEVELS[level] || LEVELS.normal;
    this.dummy = dummy; // antrenman: 'stand' | 'crouch' | 'block' | ''
    this.q = []; this.hist = []; this.lastDecision = 0;
  }

  next() {
    if (!this.q.length) return 0;
    const c = this.q[0];
    if (--c.n <= 0) this.q.shift();
    return c.b;
  }
  hold(b, n) { this.q.push({ b, n }); return this.next(); }
  press(b, dirHold = 0) {
    if (dirHold) this.q.push({ b: dirHold, n: 2 });
    this.q.push({ b, n: 3 }, { b: 0, n: 3 });
    return this.next();
  }
  move(me, id) {
    const bits = inputFor(me.cid, id);
    if (!bits) return 0;
    const dir = bits & (IN.F | IN.B | IN.D);
    return this.press(bits, dir);
  }

  think(S, i) {
    const me = S.p[i], op = S.p[1 - i];
    this.hist.push({ st: op.st, mv: op.mv, sf: op.sf });
    if (this.hist.length > 40) this.hist.shift();
    me.open = this.dummy === 'stand' || this.dummy === 'crouch';
    if (S.phase !== 'fight') { this.q.length = 0; return 0; }
    if (this.dummy === 'stand') return 0;
    if (this.dummy === 'crouch') return IN.D;
    const L = this.L;
    // tutuştan kurtulma
    if (me.st === 'throwD' && me.sf === 6 && R() < L.throwTech) return this.press(IN.TH);
    if (this.q.length) return this.next();
    if (this.dummy === 'block') {
      const op2 = this.seen();
      if (op2.st === 'move') { const m = MOVES[op.cid][op2.mv]; if (m && m.h === 'l') return this.hold(IN.D, 12); }
      return 0;
    }

    const dx = op.x - me.x, dz = op.z - me.z, dist = Math.sqrt(dx * dx + dz * dz);
    const free = me.st === 'idle' || me.st === 'walkf' || me.st === 'walkb' || me.st === 'crouch';

    // havadaki rakibe kombo
    if (op.st === 'air' && op.y < 1.3 && dist < 1.7 && (free || me.st === 'move') && R() < L.juggle) {
      const seq = R() < .5 ? ['jab', 'jab2'] : ['midkick'];
      if (free) return this.move(me, seq[0]);
      return 0;
    }
    if (!free) return 0;
    const seen = this.seen();

    // hava savunması: zıplayıp gelen rakibe aparkat
    if (seen.st === 'jump' && dist < 1.9 && R() < L.block * .6) return this.move(me, 'uppercut');
    // savunma: rakibin hamlesini gecikmeli "gör"
    if (seen.st === 'move') {
      const m = MOVES[op.cid][seen.mv];
      if (m && seen.sf < m.s && dist < m.rg + .5) {
        if (R() < L.block) {
          if (m.h === 'l' && R() < L.low) return this.hold(IN.D, 16);
          if (m.h === 't') return this.hold(IN.D, 14);
          if (!m.track && R() < L.step) return this.press(R() < .5 ? IN.U : IN.D);
          return this.hold(0, 14);
        }
      }
    }
    // cezalandırma: rakip toparlanırken
    if (op.st === 'move') {
      const m = MOVES[op.cid][op.mv];
      const rem = m.total - op.sf;
      if (op.sf >= m.s + m.a && rem > 11 && dist < 1.5 && R() < L.punish * .5) {
        if (rem > 16 && R() < .6) return this.move(me, 'uppercut');
        this.q.push({ b: IN.LP, n: 2 }, { b: 0, n: 10 }, { b: IN.LP, n: 2 }, { b: 0, n: 10 }, { b: IN.RP, n: 2 }, { b: 0, n: 4 });
        return this.next();
      }
    }
    if (op.st === 'block' && dist < 1.3 && R() < .05) return this.move(me, R() < .5 ? 'throw' : 'lowkick');
    if (op.st === 'down' || op.st === 'getup') return this.hold(R() < .4 ? IN.B : 0, 8);

    if (me.rage && !me.rageUsed && dist < 1.4 && R() < .015) return this.press(IN.RA);

    // mesafe ayarı
    // zıplayarak saldırı
    if (dist > 1.7 && dist < 2.6 && R() < L.agg * .25) {
      const atk = R() < .6 ? IN.RK : IN.RP;
      this.q.push({ b: IN.U | IN.F, n: 8 }, { b: IN.F, n: 8 }, { b: atk, n: 3 }, { b: 0, n: 24 });
      return this.next();
    }
    if (dist > 1.8) {
      if (R() < .03) { this.q.push({ b: IN.F, n: 2 }, { b: 0, n: 2 }, { b: IN.F, n: 2 }, { b: 0, n: 6 }); return this.next(); }
      if (dist < 2.7 && R() < L.agg * .35) return this.move(me, 'rush'); // hücum vuruşu mesafesi
      return this.hold(IN.F, 4 + (R() * 10 | 0));
    }
    if (R() < L.agg) return this.attack(me, op, dist);
    if (R() < .015) return this.hold(IN.B, 10 + (R() * 12 | 0));
    if (R() < .006) return this.press(R() < .5 ? IN.U : IN.D);
    if (dist > 1.4 && R() < .05) return this.hold(IN.F, 6);
    return 0;
  }

  seen() { return this.hist[Math.max(0, this.hist.length - 1 - this.L.react)] || { st: 'idle' }; }

  attack(me, op, dist) {
    const opts = [
      ['jab', 4], ['straight', 2], ['midkick', 3], ['lowkick', 3.5], ['highkick', 2], ['body', 2], ['knee', 1.5],
      ['sweep', 1.2], ['spin', .8], ['power', .8], ['frontkick', 1.2], ['sidekick', 1.2], ['elbow', 1.8], ['hook', 1], ['lowjab', 2], ['rush', .5],
      ['throw', op.st === 'idle' || op.st === 'walkb' ? 3 : .4], ['uppercut', 1.2],
    ];
    const ms = MOVES[me.cid];
    const ok = opts.filter(([id]) => ms[id] && inputFor(me.cid, id) && ms[id].rg + (ms[id].step || 0) * .6 >= dist - .05);
    if (!ok.length) return this.hold(IN.F, 6);
    let sum = ok.reduce((a, b) => a + b[1], 0), r = R() * sum;
    for (const [id, w] of ok) {
      if ((r -= w) <= 0) {
        if (id === 'jab' && R() < .6) {
          this.q.push({ b: IN.LP, n: 2 }, { b: 0, n: 11 }, { b: IN.LP, n: 2 }, { b: 0, n: 11 });
          const nx = Object.keys(MOVES[me.cid].jab2.next); // seriyi karakterin bitiricilerinden biriyle kapat
          if (R() < .7) this.q.push({ b: IN[nx[R() * nx.length | 0]], n: 2 }, { b: 0, n: 3 });
          return this.next();
        }
        if (id === 'straight' && R() < .5) {
          this.q.push({ b: IN.RP, n: 2 }, { b: 0, n: 13 }, { b: R() < .5 ? IN.LK : IN.LP, n: 2 }, { b: 0, n: 3 });
          return this.next();
        }
        if ((id === 'midkick' || id === 'lowkick') && R() < .4) {
          const dir = id === 'lowkick' ? IN.D : 0;
          this.q.push({ b: IN.LK | dir, n: 3 }, { b: 0, n: 13 }, { b: IN.RK, n: 2 }, { b: 0, n: 3 });
          return this.next();
        }
        if (id === 'body' && R() < .5) {
          this.q.push({ b: IN.F, n: 2 }, { b: IN.F | IN.RP, n: 2 }, { b: 0, n: 14 }, { b: IN.LP, n: 2 }, { b: 0, n: 3 });
          return this.next();
        }
        return this.move(me, id);
      }
    }
    return 0;
  }
}
