/* SEALED ORDERS — rules engine (pure, deterministic with a seed). Used by the AI, the simulator and the digital game. */
(function (root) {
  'use strict';
  const SO = typeof module !== 'undefined' && module.exports ? require('./cards.js') : root.SO;
  const { byId, beats } = SO;
  const FRONTS = 3, FIDX = { L: 0, C: 1, R: 2 };

  const RULES = { hand: (n, mode) => (mode === 'invasion' ? (n === 1 ? 8 : n === 3 ? 6 : 5) : 5), p2extra: 1, conveyor: true, maxRounds: 40, teamCaptures: 3, bigAt: 3, hard: false };

  function rngOf(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  let UID = 0; const inst = (id) => ({ id, u: ++UID });
  const isUnit = (d) => d.kind === 'unit' || (d.kind === 'supply' && d.dual);

  // ───────────── battle math ─────────────
  // X, Y: { units:[def], tactics:[def], land:{def,perk,fort}|null, glob:int, inv:bool, big:bool, raiders:int }
  function strOf(X, d) { return X.inv && X.big && d.str4 != null ? d.str4 : d.str; }
  function contributions(X, Y) {
    const out = [];
    let esc = 0; for (const u of X.units) if (u.kw === 'ESCORT') esc++;
    let bar = 0; for (const u of Y.units) if (u.kw === 'BARRAGE') bar++;
    let tbar = 0, camoY = false; for (const t of Y.tactics) { if (t.id === 'firemission') tbar++; if (t.id === 'camo') camoY = true; }
    const yb = new Set(Y.units.map((u) => u.br));
    const lp = X.land && X.land.perk, yfort = Y.land && Y.land.fort, ylp = Y.land && Y.land.perk;
    for (const u of X.units) {
      let s = strOf(X, u) + X.glob;
      if (u.kw === 'ESCORT') s += esc - 1; else s += esc;
      s -= bar + 2 * tbar;
      if (lp === 'plus:' + u.br) s += 1;
      if (ylp === 'neg:' + u.br) s -= 2;
      if (yfort && yfort.fx.neg === u.br) s -= 2;
      if (s < 0) s = 0;
      let dbl = false;
      if (!camoY && u.br !== 'APX') for (const b of yb) if (beats(u.br, b)) { dbl = true; break; }
      out.push(dbl ? 2 * s : s);
    }
    return out;
  }
  function snipesOf(X) { let n = 0; for (const u of X.units) if (u.kw === 'SNIPE') n++; for (const t of X.tactics) if (t.id === 'airstrike') n++; return n; }
  function applySnipe(vals, k) { const v = vals.slice(); for (let i = 0; i < k; i++) { let bi = -1; for (let j = 0; j < v.length; j++) if (v[j] > 0 && (bi < 0 || v[j] > v[bi])) bi = j; if (bi >= 0) v[bi] = 0; } return v; }
  function fortStr(X) { return X.land && X.land.fort && X.land.fort.fstr ? X.land.fort.fstr : 0; }
  function defOf(X, E) {
    if (!X.land) return 99;
    let d = X.land.def + (X.defBonus || 0);
    if (X.land.fort && X.land.fort.fx.def) d += X.land.fort.fx.def;
    for (const u of X.units) if (u.kw === 'DIGIN') d += 3;
    return Math.max(1, d - (E.raiders || 0));
  }
  const hasBreak = (X) => X.units.some((u) => u.kw === 'BREAK') || X.tactics.some((t) => t.id === 'nightops');
  /** returns {ta,tb,win:1|-1|0,margin,hit:1|-1|0} — hit 1 = B's Land is hit, -1 = A's Land is hit */
  function evalFront(A, B, tieToA) {
    const ca = applySnipe(contributions(A, B), snipesOf(B)), cb = applySnipe(contributions(B, A), snipesOf(A));
    const ta = ca.reduce((a, b) => a + b, 0) + fortStr(A), tb = cb.reduce((a, b) => a + b, 0) + fortStr(B);
    let win = ta > tb ? 1 : tb > ta ? -1 : 0;
    if (win === 0) { if (tieToA) win = 1; else if (A.land && A.land.perk === 'tiewin' && !(B.land && B.land.perk === 'tiewin')) win = 1; else if (B.land && B.land.perk === 'tiewin' && !(A.land && A.land.perk === 'tiewin')) win = -1; }
    const margin = Math.abs(ta - tb);
    const smoke = A.tactics.some((t) => t.id === 'smoke') || B.tactics.some((t) => t.id === 'smoke');
    let hit = 0;
    if (!smoke && (ta > 0 || tb > 0)) {
      if (win === 1 && B.land && (margin >= defOf(B, A) || hasBreak(A))) hit = 1;
      if (win === -1 && A.land && (margin >= defOf(A, B) || hasBreak(B))) hit = -1;
    }
    return { ta, tb, win, margin, hit };
  }

  // ───────────── game setup ─────────────
  function newGame(opt) {
    const rules = Object.assign({}, RULES, opt.rules || {});
    const r = rngOf(opt.seed || 1), mode = opt.mode || 'versus', n = opt.players || (mode === 'team' ? 4 : mode === 'invasion' ? 1 : 2);
    const g = { mode, rules, rng: r, round: 1, over: false, winner: null, log: [], removed: [], stats: { hits: 0, captures: 0, ties: 0, fronts: 0 } };
    g.mdeck = []; for (const d of SO.CARDS) if (d.where === 'market') for (let i = 0; i < d.qty; i++) g.mdeck.push(inst(d.id));
    shuffle(g.mdeck, r);
    g.market = []; for (let i = 0; i < 6; i++) g.market.push(g.mdeck.pop());
    g.reserve = { militia: 10, convoy: 10 };
    const sidePids = mode === 'versus' ? [[0], [1]] : mode === 'team' ? [[0, 2], [1, 3]] : [Array.from({ length: n }, (_, i) => i)];
    const lands = shuffle(SO.CARDS.filter((d) => d.kind === 'land').map((d) => d.id), r);
    g.sides = sidePids.map((pids) => ({ pids, lands: [0, 1, 2].map(() => ({ id: lands.pop(), state: 0, fort: null })) }));
    g.players = [];
    for (let i = 0; i < n; i++) {
      const deck = []; for (let k = 0; k < 7; k++) deck.push(inst('crate')); for (let k = 0; k < 3; k++) deck.push(inst('recruits'));
      g.players.push({ pid: i, side: sidePids.findIndex((s) => s.includes(i)), deck: shuffle(deck, r), hand: [], discard: [], fronts: [[], [], []], supply: [], removed: [] });
    }
    g.command = Math.floor(r() * n);
    if (mode === 'invasion') {
      const red = rules.hard || n === 3;
      const w = (k) => shuffle(SO.CARDS.filter((d) => d.kind === 'invader' && d.wave === k && (!d.hard || red)).map((d) => inst(d.id)), r);
      g.inv = { deck: [inst('i-overlord'), ...w(3), ...w(2), ...w(1)], fronts: [[], [], []], removed: [], big: n >= rules.bigAt };
    }
    g.handSize = rules.hand(n, mode);
    for (const p of g.players) {
      const extra = mode !== 'invasion' && g.players[g.command].side !== p.side ? rules.p2extra : 0;
      draw(g, p, g.handSize + extra);
    }
    return g;
  }
  function draw(g, p, k) {
    for (let i = 0; i < k; i++) {
      if (!p.deck.length) { if (!p.discard.length) return; p.deck = shuffle(p.discard, g.rng); p.discard = []; }
      p.hand.push(p.deck.pop());
    }
  }
  const capturedCount = (S) => S.lands.filter((L) => L.state >= 2).length;
  function commandOrder(g) { const n = g.players.length, o = []; for (let i = 0; i < n; i++) o.push((g.command + i) % n); return o; }

  /** orders: {fronts:[[cards],[cards],[cards]], supply:[cards]} — must use the whole hand */
  function placeOrders(g, pid, o) {
    const p = g.players[pid], all = [...o.fronts[0], ...o.fronts[1], ...o.fronts[2], ...o.supply];
    if (all.length !== p.hand.length || !all.every((c) => p.hand.includes(c))) throw new Error('orders must place the whole hand');
    p.fronts = o.fronts.map((f) => f.slice()); p.supply = o.supply.slice(); p.hand = [];
  }

  // ───────────── descriptors ─────────────
  function landDesc(L) { if (!L || L.state >= 2) return L ? { def: 0, perk: null, fort: null, captured: true } : null; const d = byId[L.id]; return { def: d.def, perk: d.perk, fort: L.fort ? byId[L.fort.id] : null }; }
  const jammedAt = (g, f) => g.mode === 'invasion' && g.inv.fronts[f].some((c) => c.id === 'i-pulse');
  function globOf(g, si) {
    const S = g.sides[si]; let n = 0;
    for (const pid of S.pids) { const p = g.players[pid]; for (let f = 0; f < 3; f++) if (!jammedAt(g, f)) for (const c of p.fronts[f]) if (c.id === 'backup') n++; for (const c of p.supply) if (c.id === 'backup') n++; }
    for (const L of S.lands) if (L.state < 2 && L.fort && byId[L.fort.id].fx.glob) n++;
    return n;
  }
  function sideDesc(g, si, f, emp) {
    const S = g.sides[si], units = [], tactics = [];
    for (const pid of S.pids) for (const c of g.players[pid].fronts[f]) { const d = byId[c.id]; if (isUnit(d)) units.push(d); else if (d.kind === 'tactic') tactics.push(d); }
    const dead = jammedAt(g, f) || emp;
    return { units, tactics: dead ? [] : tactics, land: landDesc(S.lands[f]), glob: globOf(g, si), inv: false, raiders: 0 };
  }
  function invDesc(g, f) {
    const units = g.inv.fronts[f].map((c) => byId[c.id]);
    const ov = g.inv.fronts.some((fr) => fr.some((c) => c.id === 'i-overlord')) ? 1 : 0;
    const glob = units.map((u) => (u.id === 'i-overlord' ? 0 : ov));
    return { units, tactics: [], land: null, glob: 0, globEach: glob, inv: true, big: g.inv.big, raiders: units.filter((u) => u.id === 'i-veil').length };
  }
  const empAt = (g, si, f) => g.sides[si].pids.some((pid) => g.players[pid].fronts[f].some((c) => c.id === 'emp'));
  function frontDescs(g, f) {
    if (g.mode === 'invasion') { const B = invDesc(g, f); B.units = B.units.map((u, i) => (B.globEach[i] ? Object.assign({}, u, { str: u.str + 1, str4: u.str4 + 1 }) : u)); return [sideDesc(g, 0, f, false), B]; }
    return [sideDesc(g, 0, f, empAt(g, 1, f)), sideDesc(g, 1, f, empAt(g, 0, f))];
  }

  // ───────────── moves ─────────────
  /** all move powers a player has after the flip */
  function movePowers(g, pid) {
    const p = g.players[pid], pw = [], S = g.sides[p.side];
    for (let f = 0; f < 3; f++) for (const c of p.fronts[f]) {
      const d = byId[c.id];
      if (d.kw === 'MOBILE') pw.push({ kind: 'mobile', card: c, from: f });
      if (d.id === 'mobility' && !jammedAt(g, f)) pw.push({ kind: 'march', to: f, card: c });
    }
    if (S.pids[0] === pid || S.pids.indexOf(pid) === 0) for (let f = 0; f < 3; f++) { const L = S.lands[f]; if (L.state < 2) { if (byId[L.id].perk === 'move1') pw.push({ kind: 'one', to: f }); if (L.fort && byId[L.fort.id].fx.move) pw.push({ kind: 'one', to: f }); } }
    return pw;
  }
  function frontOf(p, c) { for (let f = 0; f < 3; f++) if (p.fronts[f].includes(c)) return f; return -1; }
  function moveCard(p, c, to) { const f = frontOf(p, c); if (f < 0 || f === to) return false; p.fronts[f].splice(p.fronts[f].indexOf(c), 1); p.fronts[to].push(c); return true; }
  /** mv: {kind:'mobile',card,to} | {kind:'march',to,from} | {kind:'one',to,card} */
  function applyMove(g, pid, mv) {
    const p = g.players[pid];
    if (mv.kind === 'mobile' || mv.kind === 'one') return moveCard(p, mv.card, mv.to);
    if (mv.kind === 'march') { const m = p.fronts[mv.from].slice(); for (const c of m) moveCard(p, c, mv.to); return m.length > 0; }
    return false;
  }
  function invaderMoves(g) {
    const S = g.sides[0], printed = [0, 0, 0];
    for (const pid of S.pids) for (let f = 0; f < 3; f++) for (const c of g.players[pid].fronts[f]) { const d = byId[c.id]; if (isUnit(d)) printed[f] += d.str; }
    const order = [1, 0, 2].filter((f) => S.lands[f].state < 2); if (!order.length) return;
    let best = order[0]; for (const f of order) if (printed[f] < printed[best]) best = f;
    for (let f = 0; f < 3; f++) for (const c of g.inv.fronts[f].slice()) { const d = byId[c.id]; if ((d.kw === 'MOBILE' || d.mobile) && f !== best) { g.inv.fronts[f].splice(g.inv.fronts[f].indexOf(c), 1); g.inv.fronts[best].push(c); } }
  }

  // ───────────── battle ─────────────
  function hitLand(g, si, f) { const L = g.sides[si].lands[f]; if (L.state >= 2) return; L.state++; g.stats.hits++; if (L.state >= 2) { g.stats.captures++; if (L.fort) { g.removed.push(L.fort); L.fort = null; } } }
  function battle(g) {
    const res = [];
    for (let f = 0; f < 3; f++) {
      if (g.mode === 'invasion' && !g.inv.fronts[f].length) { res.push(null); continue; }
      const [A, B] = frontDescs(g, f), r = evalFront(A, B, g.mode === 'invasion'); r.f = f; res.push(r); g.stats.fronts++;
      if (g.mode === 'invasion') {
        if (r.win === 1) { const beaten = g.inv.fronts[f]; g.inv.fronts[f] = []; for (const c of beaten) { if (c.id === 'i-overlord') { g.over = true; g.winner = 0; } g.inv.removed.push(c); } r.beaten = beaten.length; }
        else if (r.hit === -1) hitLand(g, 0, f);
      } else {
        if (r.win === 0) g.stats.ties++;
        if (r.hit === 1) hitLand(g, 1, f); else if (r.hit === -1) hitLand(g, 0, f);
      }
    }
    for (const p of g.players) for (let f = 0; f < 3; f++) if (!jammedAt(g, f) && p.fronts[f].some((c) => c.id === 'rebuild')) { const L = g.sides[p.side].lands[f]; if (L.state === 1) L.state = 0; }
    if (g.mode === 'invasion') { if (!g.over && capturedCount(g.sides[0]) >= 2) { g.over = true; g.winner = -1; } }
    else {
      const need = g.mode === 'team' ? g.rules.teamCaptures : 2, c0 = capturedCount(g.sides[0]), c1 = capturedCount(g.sides[1]);
      if (c0 >= need || c1 >= need) {
        g.over = true;
        if (c0 >= need && c1 >= need) { let s0 = 0, s1 = 0; for (const x of res) if (x) { s0 += x.ta; s1 += x.tb; } g.winner = s0 > s1 ? 0 : s1 > s0 ? 1 : g.players[g.command].side; }
        else g.winner = c1 >= need ? 0 : 1;
      }
    }
    g.lastBattle = res;
    return res;
  }
  function invade(g) {
    const I = g.inv, out = []; if (!I.deck.length) return out;
    const top = byId[I.deck[I.deck.length - 1].id], k = top.wave >= 4 ? 1 : top.wave;
    for (let i = 0; i < k && I.deck.length; i++) { const c = I.deck.pop(); I.fronts[FIDX[byId[c.id].front]].push(c); out.push(c); }
    return out;
  }

  // ───────────── buying ─────────────
  function supplyOf(g, pid) {
    const p = g.players[pid]; let s = 0;
    for (const c of p.supply) { const d = byId[c.id]; if (d.kind === 'supply') s += d.sup; }
    for (const L of g.sides[p.side].lands) if (L.state < 2) { const pk = byId[L.id].perk; if (pk === 'sup1') s += 1; else if (pk === 'sup2') s += 2; }
    return s;
  }
  function offers(g) {
    const o = [];
    g.market.forEach((c, i) => { if (c) o.push({ key: 'm' + c.u, slot: i, card: c, def: byId[c.id], cost: byId[c.id].cost }); });
    for (const id of ['militia', 'convoy']) if (g.reserve[id] > 0) o.push({ key: 'r' + id, reserve: id, def: byId[id], cost: byId[id].cost });
    return o;
  }
  /** buy an offer; forts need landIdx (an uncaptured Land of the buyer's side) */
  function buy(g, pid, offer, landIdx) {
    const p = g.players[pid];
    let c;
    if (offer.reserve) { g.reserve[offer.reserve]--; c = inst(offer.reserve); }
    else { const i = g.market.indexOf(offer.card); if (i < 0) throw new Error('not in market'); c = g.market.splice(i, 1)[0]; g.market.push(g.mdeck.pop() || null); g.market = g.market.filter(Boolean); }
    const d = byId[c.id];
    if (d.kind === 'fort') { const L = g.sides[p.side].lands[landIdx]; if (!L || L.state >= 2) throw new Error('fort needs an uncaptured Land'); if (L.fort) g.removed.push(L.fort); L.fort = c; }
    else p.discard.push(c);
    return c;
  }
  function afterBuy(g, pid, trashPick) {
    const p = g.players[pid];
    const camps = [...p.supply, ...p.fronts[0], ...p.fronts[1], ...p.fronts[2]].filter((c) => c.id === 'returnduty').length;
    if (camps && trashPick) { const pick = trashPick(p.supply.filter((c) => c.id !== 'returnduty'), 2 * camps) || []; for (const c of pick.slice(0, 2 * camps)) { const i = p.supply.indexOf(c); if (i >= 0) { p.supply.splice(i, 1); p.removed.push(c); } } }
    for (const c of p.supply.slice()) if (byId[c.id].oneshot) { p.supply.splice(p.supply.indexOf(c), 1); p.removed.push(c); }
  }
  function extraDraws(g, p) {
    let n = 0;
    for (const c of [...p.supply, ...p.fronts[0], ...p.fronts[1], ...p.fronts[2]]) { const d = byId[c.id]; if (d.kw === 'INTEL') n++; if (d.id === 'intel') n += 2; }
    for (const L of g.sides[p.side].lands) if (L.state < 2) { if (byId[L.id].perk === 'draw1') n++; if (L.fort && byId[L.fort.id].fx.draw) n++; }
    return n;
  }
  function cleanup(g) {
    for (const p of g.players) {
      const k = g.handSize + extraDraws(g, p);
      p.discard.push(...p.fronts[0], ...p.fronts[1], ...p.fronts[2], ...p.supply); p.fronts = [[], [], []]; p.supply = [];
      draw(g, p, k);
    }
    if (g.rules.conveyor && g.market.length) { g.mdeck.unshift(g.market.shift()); const n = g.mdeck.pop(); if (n) g.market.push(n); }
    g.command = (g.command + 1) % g.players.length;
    g.round++;
    if (g.round > g.rules.maxRounds && !g.over) { g.over = true; g.winner = g.mode === 'invasion' ? -1 : null; }
  }

  const api = { RULES, FRONTS, rngOf, shuffle, inst, isUnit, contributions, evalFront, defOf, newGame, draw, capturedCount, commandOrder, placeOrders, frontDescs, sideDesc, invDesc, landDesc, movePowers, frontOf, moveCard, applyMove, invaderMoves, battle, invade, supplyOf, offers, buy, afterBuy, extraDraws, cleanup, jammedAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SOE = api;
})(typeof window !== 'undefined' ? window : globalThis);
