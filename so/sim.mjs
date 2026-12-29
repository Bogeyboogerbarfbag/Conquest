// node so/sim.mjs --mode versus|team|invasion --n 200 --p balanced,balanced --players 1 --rules '{}'
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const SO = require('./cards.js'), E = require('./engine.js'), AI = require('./ai.js');

export function playGame(opt) {
  const g = E.newGame({ mode: opt.mode, players: opt.players, seed: opt.seed, rules: opt.rules });
  const per = g.players.map((p, i) => AI.persona(opt.personas[i % opt.personas.length], opt.overs ? opt.overs[i % opt.overs.length] : undefined));
  const tr = { buys: g.players.map(() => []) };
  while (!g.over) {
    if (g.mode === 'invasion') E.invade(g);
    for (const p of g.players) E.placeOrders(g, p.pid, AI.chooseOrders(g, p.pid, per[p.pid]));
    for (const pid of E.commandOrder(g)) AI.doMoves(g, pid, per[pid]);
    if (g.mode === 'invasion') E.invaderMoves(g);
    E.battle(g);
    if (g.over) break;
    for (const pid of E.commandOrder(g)) {
      for (const o of AI.chooseBuys(g, pid, per[pid])) {
        const live = E.offers(g).find((x) => (o.reserve ? x.reserve === o.reserve : x.card === o.card));
        if (!live || live.cost > E.supplyOf(g, pid) - tr.spent) continue;
        const land = o.def.kind === 'fort' ? AI.chooseFortLand(g, pid, o.def) : null;
        if (o.def.kind === 'fort' && land < 0) continue;
        E.buy(g, pid, live, land); tr.buys[pid].push({ id: o.def.id, round: g.round });
        tr.spent = (tr.spent || 0) + live.cost;
      }
      tr.spent = 0;
      E.afterBuy(g, pid, AI.trashPick(g, pid));
    }
    E.cleanup(g);
  }
  return { g, tr };
}

const isMain = process.argv[1] && process.argv[1].endsWith('sim.mjs');
if (isMain) {
  const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
  const mode = opt('--mode', 'versus'), N = +opt('--n', 200), personas = opt('--p', 'balanced').split(','), players = +opt('--players', mode === 'team' ? 4 : mode === 'invasion' ? 1 : 2);
  const rules = JSON.parse(opt('--rules', '{}'));
  if (rules.hand) { const s = rules.hand; rules.hand = new Function('n', 'mode', 'return ' + s); }
  const t0 = Date.now(), rounds = [], wins = {}, seat = {}, buys = {}, buyW = {}, landW = {}, landN = {};
  let hits = 0, ties = 0, fronts = 0, draws = 0, pw = 0, ovr = 0, lost = 0;
  for (let i = 0; i < N; i++) {
    const swap = i % 2 === 1, ps = swap ? personas.slice().reverse() : personas;
    const { g, tr } = playGame({ mode, players, seed: 1000 + i, personas: ps, rules });
    rounds.push(g.round); hits += g.stats.hits; ties += g.stats.ties; fronts += g.stats.fronts;
    if (mode === 'invasion') { if (g.winner === 0) pw++; if (g.inv.removed.length + g.inv.fronts.flat().length >= 0 && (g.inv.deck.length === 0)) ovr++; lost += E.capturedCount(g.sides[0]); continue; }
    if (g.winner == null) { draws++; continue; }
    wins['side' + g.winner] = (wins['side' + g.winner] || 0) + 1;
    g.players.forEach((p, k) => { const nm = ps[k % ps.length]; seat[nm] = seat[nm] || [0, 0]; seat[nm][1]++; if (p.side === g.winner) seat[nm][0]++;
      for (const b of tr.buys[k]) { buys[b.id] = (buys[b.id] || 0) + 1; buyW[b.id] = (buyW[b.id] || 0) + (p.side === g.winner ? 1 : 0); } });
    g.sides.forEach((S, si) => S.lands.forEach((L) => { landN[L.id] = (landN[L.id] || 0) + 1; if (si === g.winner) landW[L.id] = (landW[L.id] || 0) + 1; }));
  }
  rounds.sort((x, y) => x - y);
  const q = (p) => rounds[Math.floor(p * (rounds.length - 1))];
  console.log(`mode=${mode} N=${N} p=${personas} players=${players} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log(`rounds avg ${(rounds.reduce((x, y) => x + y, 0) / N).toFixed(1)} p10 ${q(.1)} med ${q(.5)} p90 ${q(.9)} max ${rounds[N - 1]}  hits/game ${(hits / N).toFixed(1)} ties ${(100 * ties / Math.max(1, fronts)).toFixed(1)}%`);
  if (mode === 'invasion') { console.log(`players win ${(100 * pw / N).toFixed(1)}%  overlord reached ${(100 * ovr / N).toFixed(1)}%  lands lost ${(lost / N).toFixed(2)}`); }
  else {
    console.log(`side0 ${(100 * (wins.side0 || 0) / N).toFixed(1)}% side1 ${(100 * (wins.side1 || 0) / N).toFixed(1)}% draw ${(100 * draws / N).toFixed(1)}%`);
    for (const k in seat) console.log(`  ${k.padEnd(10)} ${(100 * seat[k][0] / seat[k][1]).toFixed(1)}% (${seat[k][1]})`);
    console.log('lands win%: ' + Object.keys(landN).map((k) => `${k} ${Math.round(100 * (landW[k] || 0) / landN[k])}`).join('  '));
    const ks = Object.keys(buys).sort((x, y) => buys[y] - buys[x]);
    console.log('buys/game (buyer win%): ' + ks.map((k) => `${k} ${(buys[k] / N).toFixed(2)}/${Math.round(100 * buyW[k] / buys[k])}`).join('  '));
    console.log('never bought: ' + SO.CARDS.filter((d) => (d.where === 'market' || d.where === 'reserve') && !buys[d.id]).map((d) => d.id).join(', '));
  }
}
