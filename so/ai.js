/* SEALED ORDERS — computer opponent. Monte-Carlo orders, value-based buying. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const SO = node ? require('./cards.js') : root.SO;
  const E = node ? require('./engine.js') : root.SOE;
  const { byId } = SO;

  const BASE = { K: 22, M: 8, econ: 0.75, mil: 1.0, bluff: 0.06, trash: 1.0 };
  const PRESETS = { balanced: {}, economy: { econ: 1.2, mil: 0.85 }, rush: { econ: 0.45, mil: 1.25 }, novice: { K: 6, M: 3, econ: 0.6, bluff: 0.15 }, random: { random: true } };
  const persona = (name, over) => Object.assign({}, BASE, PRESETS[name] || {}, over || {});

  const allCards = (p) => [...p.deck, ...p.hand, ...p.discard, ...p.fronts.flat(), ...p.supply];
  const KWV = { INTEL: 0.9, ESCORT: 0.8, BARRAGE: 0.8, SNIPE: 1.4, BREAK: 1.1, MOBILE: 0.6, DIGIN: 0.5 };
  const TACV = { airstrike: 3.2, firemission: 2.6, smoke: 1.2, mobility: 1.0, intel: 2.2, returnduty: 1.8, backup: 2.6, nightops: 2.0, rebuild: 1.0, camo: 1.2, emp: 1.0 };

  function ctxOf(g, pid, P) {
    const p = g.players[pid], mine = allCards(p);
    let sup = 0; for (const c of mine) { const d = byId[c.id]; if (d.kind === 'supply') sup += d.sup; }
    const econ = (5 * sup) / Math.max(1, mine.length);
    const base = Math.min(1.6, Math.max(0.4, 1.6 - 0.07 * g.round));
    const need = econ < 4.5 ? 1.5 : econ < 6 ? 1.15 : econ > 8 ? 0.6 : 0.9;
    return { supW: P.econ * base * need, size: mine.length, round: g.round };
  }
  function cardPower(d, ctx, P) {
    if (d.kind === 'supply') return ctx.supW * d.sup * 1.35 + (d.dual ? 0.8 * d.str * P.mil : 0) + (d.kw === 'INTEL' ? KWV.INTEL : 0) - (d.oneshot ? 1.2 : 0);
    if (d.kind === 'unit') { const pb = d.br === 'APX' ? 0 : 0.45; return P.mil * (d.str * (1 + pb * 0.6) + (d.br === 'APX' ? d.str * 0.35 : 0) + (KWV[d.kw] || 0)); }
    if (d.kind === 'tactic') return P.mil * (TACV[d.id] || 1);
    return 0;
  }
  function fortValue(g, pid, d, P) {
    const horizon = Math.max(2, 14 - g.round);
    const v = d.fx.def ? 0.35 : d.fx.fstr ? 0.6 : d.fx.neg ? 0.25 : d.fx.move ? 0.2 : d.fx.draw ? 0.45 : d.fx.glob ? 0.75 : 0.2;
    return v * horizon * P.mil;
  }
  function chooseFortLand(g, pid, d) {
    const S = g.sides[g.players[pid].side]; let best = -1, bv = -1e9;
    S.lands.forEach((L, i) => { if (L.state >= 2) return; let v = (L.fort ? -3 : 0) + (L.state === 1 ? 2 : 0) - byId[L.id].def * 0.2; if (d.fx.def) v += L.state === 1 ? 2 : 0; if (v > bv) { bv = v; best = i; } });
    return best;
  }
  /** returns list of offers to buy (in order) */
  function chooseBuys(g, pid, P) {
    const budget = E.supplyOf(g, pid), offs = E.offers(g).filter((o) => o.cost <= budget);
    if (P.random) { const out = []; let b = budget; for (const o of E.shuffle(offs.slice(), g.rng)) if (o.cost <= b && Math.random() < 0.5) { out.push(o); b -= o.cost; } return out; }
    const ctx = ctxOf(g, pid, P);
    const val = (o) => (o.def.kind === 'fort' ? fortValue(g, pid, o.def, P) : (cardPower(o.def, ctx, P) - 2.1) * 5 / Math.sqrt(ctx.size + 1) * 1.6);
    const vs = offs.map((o) => ({ o, v: val(o) })).filter((x) => x.v > 0);
    let best = [], bv = 0;
    const rec = (i, left, pick, sum, forts) => {
      if (sum > bv) { bv = sum; best = pick.slice(); }
      if (pick.length >= 3) return;
      for (let j = i; j < vs.length; j++) { const x = vs[j]; if (x.o.cost > left) continue; if (x.o.def.kind === 'fort' && forts >= 1) continue; if (x.o.reserve && pick.filter((p) => p.reserve === x.o.reserve).length >= 2) continue; pick.push(x.o); rec(x.o.reserve ? j : j + 1, left - x.o.cost, pick, sum + x.v, forts + (x.o.def.kind === 'fort' ? 1 : 0)); pick.pop(); }
    };
    rec(0, budget, [], 0, 0);
    return best;
  }
  function trashPick(g, pid) { return (cards, k) => cards.filter((c) => c.id === 'crate' || c.id === 'recruits').sort((a, b) => (a.id === 'recruits' ? -1 : 1)).slice(0, g.round > 2 ? k : Math.min(k, 1)); }

  // ───────────── orders ─────────────
  const isUnitDef = (d) => d.kind === 'unit' || (d.kind === 'supply' && d.dual);
  function randomPlacement(hand, r, P, styleBias) {
    const o = { fronts: [[], [], []], supply: [] };
    const focus = Math.floor(r() * 3), style = styleBias != null ? styleBias : Math.floor(r() * 4);
    for (const c of hand) {
      const d = byId[c.id];
      if (d.kind === 'supply' && !d.dual) { if (r() < P.bluff) o.fronts[Math.floor(r() * 3)].push(c); else o.supply.push(c); continue; }
      if (d.kind === 'supply' && d.dual) { (r() < 0.5 ? o.supply : o.fronts[Math.floor(r() * 3)]).push(c); continue; }
      if (d.id === 'intel' || d.id === 'returnduty' || d.id === 'backup') { (r() < 0.6 ? o.supply : o.fronts[Math.floor(r() * 3)]).push(c); continue; }
      let f;
      if (style === 0) f = Math.floor(r() * 3);
      else if (style === 1) f = r() < 0.7 ? focus : Math.floor(r() * 3);
      else if (style === 2) f = r() < 0.5 ? focus : (focus + 1 + Math.floor(r() * 2)) % 3;
      else f = [focus, (focus + 1) % 3][Math.floor(r() * 2)];
      o.fronts[f].push(c);
    }
    return o;
  }
  function placementValue(g, pid, o, enemy, P, ctx) {
    // temporarily install o (and the sampled enemy orders) and evaluate each Front
    const me = g.players[pid], saveF = me.fronts, saveS = me.supply;
    me.fronts = o.fronts; me.supply = o.supply;
    const saves = []; if (enemy) for (const [ep, eo] of enemy) { saves.push([ep, ep.fronts, ep.supply]); ep.fronts = eo.fronts; ep.supply = eo.supply; }
    const si = me.side, S = g.sides[si];
    let v = 0;
    for (let f = 0; f < 3; f++) {
      const [A, B] = E.frontDescs(g, f);
      const mineA = si === 0, r = E.evalFront(A, B, g.mode === 'invasion');
      const hitMe = mineA ? r.hit === -1 : r.hit === 1, hitThem = mineA ? r.hit === 1 : r.hit === -1;
      if (g.mode === 'invasion') {
        if (!g.inv.fronts[f].length) continue;
        const myL = S.lands[f];
        if (r.win === 1) v += 0.8 * B.units.reduce((a, u) => a + (g.inv.big ? u.str4 : u.str), 0) + (g.inv.fronts[f].some((c) => c.id === 'i-overlord') ? 500 : 0);
        else { v -= 0.35 * B.units.reduce((a, u) => a + (g.inv.big ? u.str4 : u.str), 0); if (hitMe) v -= myL.state === 1 ? (E.capturedCount(S) >= 1 ? 400 : 40) : 16; }
        continue;
      }
      const OS = g.sides[1 - si], theirL = OS.lands[f], myL = S.lands[f];
      if (hitThem && theirL.state < 2) v += theirL.state === 1 ? (E.capturedCount(OS) >= (g.mode === 'team' ? g.rules.teamCaptures - 1 : 1) ? 300 : 40) : 14;
      if (hitMe && myL.state < 2) v -= myL.state === 1 ? (E.capturedCount(S) >= (g.mode === 'team' ? g.rules.teamCaptures - 1 : 1) ? 300 : 40) : 14;
      v += 0.04 * (mineA ? r.ta - r.tb : r.tb - r.ta);
    }
    let sup = 0; for (const c of o.supply) { const d = byId[c.id]; if (d.kind === 'supply') sup += d.sup; if (d.id === 'intel') v += 2; }
    v += ctx.supW * 1.7 * sup;
    me.fronts = saveF; me.supply = saveS; for (const [ep, f0, s0] of saves) { ep.fronts = f0; ep.supply = s0; }
    return v;
  }
  function sampleEnemy(g, pid, P) {
    const me = g.players[pid], out = [];
    for (const ep of g.players) {
      if (ep.side === me.side) { if (ep.pid !== pid && (ep.fronts.flat().length || ep.supply.length)) out.push([ep, { fronts: ep.fronts, supply: ep.supply }]); continue; }
      const pool = E.shuffle([...ep.deck, ...ep.hand], g.rng).slice(0, Math.max(5, ep.hand.length));
      out.push([ep, randomPlacement(pool, g.rng, Object.assign({}, P, { bluff: 0.08 }))]);
    }
    return out;
  }
  function polish(g, pid, o, score) {
    let best = o, bv = score(o);
    for (let it = 0; it < 2; it++) {
      const cards = [...best.fronts.flat(), ...best.supply];
      for (const c of cards) for (let t = 0; t < 4; t++) {
        const n = { fronts: best.fronts.map((f) => f.filter((x) => x !== c)), supply: best.supply.filter((x) => x !== c) };
        if (t < 3) n.fronts[t].push(c); else n.supply.push(c);
        const v = score(n); if (v > bv + 1e-9) { bv = v; best = n; }
      }
    }
    return best;
  }
  function chooseOrders(g, pid, P) {
    const p = g.players[pid], ctx = ctxOf(g, pid, P);
    if (P.random) return randomPlacement(p.hand, g.rng, { bluff: 0.3 });
    if (g.mode === 'invasion') {
      const score = (o) => placementValue(g, pid, o, sampleEnemy(g, pid, P), P, ctx);
      let best = null, bv = -1e9;
      for (let k = 0; k < P.K; k++) { const o = randomPlacement(p.hand, g.rng, P, k % 4); const v = score(o); if (v > bv) { bv = v; best = o; } }
      return polish(g, pid, best, score);
    }
    const samples = []; for (let m = 0; m < P.M; m++) samples.push(sampleEnemy(g, pid, P));
    const score = (o) => { let s = 0; for (const e of samples) s += placementValue(g, pid, o, e, P, ctx); return s / samples.length; };
    let best = null, bv = -1e9;
    for (let k = 0; k < P.K; k++) { const o = randomPlacement(p.hand, g.rng, P, k % 4); const v = score(o); if (v > bv) { bv = v; best = o; } }
    return polish(g, pid, best, score);
  }
  /** greedy moves: try each power, keep it if it improves the (known) board */
  function doMoves(g, pid, P) {
    const ctx = ctxOf(g, pid, P), me = g.players[pid];
    const known = g.players.filter((q) => q.pid !== pid).map((q) => [q, { fronts: q.fronts, supply: q.supply }]);
    const val = () => placementValue(g, pid, { fronts: me.fronts, supply: me.supply }, known, P, ctx);
    for (const pw of E.movePowers(g, pid)) {
      let bestMv = null, bv = val();
      const cands = [];
      if (pw.kind === 'mobile') for (let t = 0; t < 3; t++) if (t !== pw.from) cands.push({ kind: 'mobile', card: pw.card, to: t });
      if (pw.kind === 'march') for (let s = 0; s < 3; s++) if (s !== pw.to) cands.push({ kind: 'march', to: pw.to, from: s });
      if (pw.kind === 'one') for (let s = 0; s < 3; s++) if (s !== pw.to) for (const c of me.fronts[s]) cands.push({ kind: 'one', to: pw.to, card: c });
      for (const mv of cands) {
        const snap = me.fronts.map((f) => f.slice());
        if (E.applyMove(g, pid, mv)) { const v = val(); if (v > bv) { bv = v; bestMv = mv; } }
        me.fronts = snap;
      }
      if (bestMv) E.applyMove(g, pid, bestMv);
    }
  }
  const api = { persona, PRESETS, chooseOrders, chooseBuys, chooseFortLand, trashPick, doMoves, cardPower };
  if (node) module.exports = api; else root.SOAI = api;
})(typeof window !== 'undefined' ? window : globalThis);
