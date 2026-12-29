/* SEALED ORDERS — card data (single source for engine, AI, simulator, print renders and the digital game).
   Seven branches on a wheel: each branch counts double against the next two.
   INFANTRY → CYBER → SPACE → SPEC OPS → NAVAL → AIR → ARMOR → (back to INFANTRY)
   APEX units have no branch: they never count double, and nothing counts double against them. */
(function (root) {
  'use strict';
  const GAME = { name: 'SEALED ORDERS', short: 'Sealed Orders', tagline: 'Hold your lands. Break the invasion.', set: 'SO1', year: 2026, version: '2.0' };

  const WHEEL = ['INF', 'CYB', 'SPC', 'SOF', 'NAV', 'AIR', 'ARM'];
  const BR = {
    INF: { name: 'Infantry', color: '#6f8f35', dark: '#1f2a0e' },
    CYB: { name: 'Cyber', color: '#8b4cf0', dark: '#1e0c42' },
    SPC: { name: 'Space', color: '#5b6fd6', dark: '#0b1030' },
    SOF: { name: 'Spec Ops', color: '#c52a3c', dark: '#2a060c' },
    NAV: { name: 'Naval', color: '#14a0a8', dark: '#032f33' },
    AIR: { name: 'Air', color: '#3592e6', dark: '#0a2a50' },
    ARM: { name: 'Armor', color: '#d9722a', dark: '#3d1a05' },
    APX: { name: 'Apex', color: '#e2b23a', dark: '#2b1f04' },
  };
  for (let i = 0; i < WHEEL.length; i++) BR[WHEEL[i]].beats = [WHEEL[(i + 1) % 7], WHEEL[(i + 2) % 7]];
  BR.APX.beats = [];

  const KW = {
    INTEL: ['INTEL', 'Draw 1 extra card at the end of this round.'],
    ESCORT: ['ESCORT', 'Your other units here get +1.'],
    BARRAGE: ['BARRAGE', 'Enemy units here get −1.'],
    SNIPE: ['SNIPE', 'Pick one enemy unit here. It counts 0.'],
    BREAK: ['BREAKTHROUGH', 'If you win here, you hit their Land, no matter how much you won by.'],
    MOBILE: ['MOBILE', 'After the flip, you may move this to another of your Fronts.'],
    DIGIN: ['DIG IN', 'Your Land here gets +3 Defense this round.'],
  };
  const APEX_TEXT = 'No branch: it never counts double, and nothing counts double against it.';

  const C = [];
  const add = (o) => C.push(o);

  // ── starter deck: 7 Supply Crates + 3 Recruits each ──────────────────────
  add({ id: 'crate', name: 'Supply Crate', kind: 'supply', where: 'starter', per: 7, cost: 0, sup: 1, art: 'supply', flavor: 'Beans, bullets, batteries. Wars are won here.' });
  add({ id: 'recruits', name: 'Recruits', kind: 'unit', br: 'INF', where: 'starter', per: 3, cost: 0, str: 1, sub: 'Fresh Volunteers', art: 'reinforce', flavor: 'Two weeks ago they were farmers.' });

  // ── reserve (always for sale) ─────────────────────────────────────────────
  add({ id: 'militia', name: 'Militia', kind: 'unit', br: 'INF', where: 'reserve', qty: 10, cost: 2, str: 2, sub: 'Home Guard', art: 'outrider', flavor: 'They know every ditch and hedgerow.' });
  add({ id: 'convoy', name: 'Supply Convoy', kind: 'supply', where: 'reserve', qty: 10, cost: 3, sup: 2, art: 'sup-ARM', flavor: 'Fuel first. Then everything else.' });

  // ── market supply ─────────────────────────────────────────────────────────
  add({ id: 'cargo', name: 'Cargo Ship', kind: 'supply', where: 'market', qty: 3, cost: 6, sup: 3, art: 'sup-NAV', flavor: 'One hull, ten thousand tons of tomorrow.' });
  add({ id: 'ammodump', name: 'Ammo Dump', kind: 'supply', where: 'market', qty: 2, cost: 4, sup: 2, kw: 'INTEL', art: 'sup-INF', flavor: 'Count it twice. Guard it three times.' });
  add({ id: 'datacache', name: 'Data Cache', kind: 'supply', where: 'market', qty: 2, cost: 5, sup: 2, str: 2, br: 'CYB', dual: true, sub: 'Field Server', art: 'sup-CYB', text: 'In your Supply pile: Supply 2. At a Front: a Cyber unit with Strength 2.', flavor: 'Petabytes of leverage.' });
  add({ id: 'launchwindow', name: 'Launch Window', kind: 'supply', where: 'market', qty: 2, cost: 2, sup: 4, oneshot: true, art: 'sup-SPC', text: 'After you buy, remove this card from the game.', flavor: 'Go now, or wait a month.' });

  // ── units: [id(art), name, branch, str, cost, kw, qty, sub, flavor] ───────
  const U = [
    // Infantry — beats Cyber, Space
    ['rook', 'Rifle Squad', 'INF', 3, 3, null, 3, 'Line Infantry', 'Every war is won by the squad that keeps moving.'],
    ['longshot', 'Sniper Team', 'INF', 2, 4, 'SNIPE', 2, 'Marksman Pair', 'Wind left to right, four clicks.'],
    ['thumper', 'Mortar Section', 'INF', 3, 4, 'BARRAGE', 2, 'Light Mortars', 'Up and over. Every time.'],
    ['sapper', 'Combat Engineers', 'INF', 2, 4, 'DIGIN', 2, 'Field Engineers', 'Give us an hour and a shovel.'],
    ['breacher', 'Assault Squad', 'INF', 4, 5, 'BREAK', 2, 'Entry Team', 'The door is a formality.'],
    ['vanguard', 'Veteran Platoon', 'INF', 6, 6, null, 2, 'Seasoned Riflemen', 'They have seen this before.'],
    ['warden', 'Anti-Armor Team', 'INF', 5, 6, 'ESCORT', 1, 'Missile Crew', 'Sixty tons, undone by one good shot.'],
    // Cyber — beats Space, Spec Ops
    ['spark', 'Quadcopter', 'CYB', 1, 2, 'INTEL', 3, 'Recon Drone', 'A buzz, a blink, a map.'],
    ['locust', 'Drone Swarm', 'CYB', 3, 3, null, 3, 'Loitering Munitions', 'A hundred small problems.'],
    ['cipher', 'Cyber Attack Team', 'CYB', 2, 4, 'BARRAGE', 2, 'Network Intrusion', 'Your radios now play our music.'],
    ['firewall', 'Cyber Defense Center', 'CYB', 2, 4, 'DIGIN', 2, 'Hardened Network', 'Access denied. Permanently.'],
    ['harbinger', 'Stealth Drone', 'CYB', 4, 6, 'SNIPE', 1, 'Unmanned Hunter', 'It picked its target an hour ago.'],
    ['golem', 'Robot Tank', 'CYB', 5, 5, null, 2, 'Robotic Combat Vehicle', 'No crew. No fear. No pause.'],
    ['nexus', 'AI Battle Network', 'CYB', 6, 8, 'ESCORT', 1, 'Machine Command', 'It sees every move a second early.'],
    // Space — beats Spec Ops, Naval
    ['watcher', 'Spy Satellite', 'SPC', 1, 2, 'INTEL', 3, 'Reconnaissance Satellite', 'Nothing hides from orbit for long.'],
    ['dart', 'Rapid Rocket', 'SPC', 3, 3, null, 3, 'Quick Launch', 'Fueled at dawn, overhead by noon.'],
    ['lattice', 'Comms Swarm', 'SPC', 2, 4, 'ESCORT', 2, 'Satellite Mesh', 'Ten thousand voices, one signal.'],
    ['comet', 'Spaceplane', 'SPC', 3, 5, 'MOBILE', 2, 'Orbital Shuttle', 'Wherever you need us, in forty minutes.'],
    ['halo', 'Orbital Laser', 'SPC', 4, 5, 'BARRAGE', 2, 'Laser Platform', 'A straight line from heaven.'],
    ['nova', 'Railgun Satellite', 'SPC', 4, 6, 'SNIPE', 1, 'Orbital Railgun', 'Mach twenty, no warhead needed.'],
    ['tungsten', 'Kinetic Platform', 'SPC', 6, 8, 'BREAK', 1, 'Orbital Bombardment', 'Rods from the sky.'],
    // Spec Ops — beats Naval, Air
    ['ghost', 'Recon Operator', 'SOF', 1, 2, 'INTEL', 3, 'Long-Range Scout', 'Seen, not heard. Then gone.'],
    ['shade', 'Night Raiders', 'SOF', 3, 3, null, 3, 'Raid Team', 'Quiet boots. Loud ending.'],
    ['skyfall', 'Jump Team', 'SOF', 3, 4, 'MOBILE', 2, 'High-Altitude Drop', 'They left the plane at 30,000 feet.'],
    ['revenant', 'Recon Snipers', 'SOF', 2, 4, 'SNIPE', 2, 'Hide Team', 'One shot. One less problem.'],
    ['kraken', 'Combat Divers', 'SOF', 4, 5, 'BREAK', 2, 'Swimmer Team', 'They came out of the river at 0300.'],
    ['nightstalker', 'Night Gunship', 'SOF', 4, 6, 'MOBILE', 1, 'Special Ops Helicopter', 'It owns the dark.'],
    ['phantom', 'Operations Commander', 'SOF', 4, 6, 'ESCORT', 1, 'Special Ops Lead', 'Nobody knows his name. Everybody follows it.'],
    // Naval — beats Air, Armor
    ['remora', 'Drone Boat', 'NAV', 1, 2, 'INTEL', 3, 'Unmanned Vessel', 'Small, cheap, and always watching.'],
    ['riptide', 'Fast Attack Craft', 'NAV', 3, 3, null, 3, 'Patrol Boat', 'Forty knots of bad news.'],
    ['surfrider', 'Assault Hovercraft', 'NAV', 3, 4, 'MOBILE', 2, 'Landing Craft', 'Beach, marsh, river: all the same.'],
    ['barracuda', 'Missile Boat', 'NAV', 3, 5, 'BARRAGE', 2, 'Strike Craft', 'Eight missiles, one salvo.'],
    ['aegis', 'Destroyer', 'NAV', 4, 5, 'DIGIN', 2, 'Guided-Missile Destroyer', 'The coast is closed.'],
    ['orca', 'Hunter Submarine', 'NAV', 4, 6, 'SNIPE', 1, 'Attack Submarine', 'You will not hear it coming.'],
    ['ironclad', 'Battleship', 'NAV', 7, 7, null, 1, 'Capital Ship', 'Seventy thousand tons of argument.'],
    // Air — beats Armor, Infantry
    ['hornet', 'Scout Helicopter', 'AIR', 1, 2, 'INTEL', 3, 'Light Helicopter', 'Eyes over the next hill.'],
    ['kestrel', 'Attack Plane', 'AIR', 4, 4, null, 3, 'Light Attack Aircraft', 'Low, slow, and very loud.'],
    ['sentinel', 'Early Warning Jet', 'AIR', 2, 4, 'ESCORT', 2, 'Airborne Radar', 'It sees the whole battle at once.'],
    ['griffin', 'Heavy-Lift Helicopter', 'AIR', 3, 5, 'MOBILE', 2, 'Transport', 'Pick up at the ridge. Drop at the gap.'],
    ['stormcrow', 'Gunship', 'AIR', 5, 6, 'MOBILE', 1, 'Attack Helicopter', 'It hovers. It waits. It wins.'],
    ['strikeeagle', 'Strike Fighter', 'AIR', 4, 6, 'SNIPE', 1, 'Dual-Role Fighter', 'In at treetop height, out before the echo.'],
    ['valkyrie', 'Stealth Bomber', 'AIR', 6, 8, 'BREAK', 1, 'Strategic Bomber', 'The ground shakes for a mile.'],
    // Armor — beats Infantry, Cyber
    ['lynx', 'Armored Car', 'ARM', 2, 3, 'INTEL', 2, 'Recon Vehicle', 'Fast wheels, sharp eyes.'],
    ['scorpion', 'Light Tank', 'ARM', 4, 4, null, 3, 'Fast Tank', 'Always first through the gap.'],
    ['bulldog', 'Armored Carrier', 'ARM', 2, 4, 'ESCORT', 2, 'Troop Carrier', 'Nine riders, one ramp.'],
    ['hailstorm', 'Rocket Launcher', 'ARM', 3, 5, 'BARRAGE', 2, 'Rocket Artillery', 'Forty seconds. Forty rockets.'],
    ['hammer', 'Howitzer', 'ARM', 3, 5, 'BREAK', 2, 'Self-Propelled Gun', 'From over the hill, with regards.'],
    ['ironside', 'Battle Tank', 'ARM', 6, 6, null, 2, 'Main Battle Tank', 'Steel, speed and a very big gun.'],
    ['juggernaut', 'Juggernaut', 'ARM', 9, 9, null, 1, 'Super-Heavy Tank', 'Roads are a suggestion.'],
    // Apex — no branch
    ['skybreaker', 'Skybreaker', 'APX', 3, 5, null, 1, 'Prototype Missile Launcher', 'Nothing flies near it twice.'],
    ['atlas', 'Exo Squad', 'APX', 5, 7, null, 1, 'Powered Exoskeletons', 'Every soldier carries a tank’s worth of steel.'],
    ['starhammer', 'Orbital Drop', 'APX', 4, 7, 'MOBILE', 1, 'Drop-Pod Assault', 'Down from orbit, wherever it hurts.'],
    ['hydra', 'Hypersonic Battery', 'APX', 4, 7, 'BARRAGE', 1, 'Missile Battery', 'Launch to impact: ninety seconds.'],
    ['aurora', 'Laser Tank', 'APX', 7, 8, null, 1, 'High-Energy Laser', 'Silent. Endless. Precise.'],
    ['vanquisher', 'Breakline Armor', 'APX', 7, 9, 'ESCORT', 1, 'Powered Assault Suits', 'Walking steel. The line breaks where they step.'],
    ['behemoth', 'Mobile Fortress', 'APX', 8, 9, 'DIGIN', 1, 'Walking Citadel', 'A fortress that refuses to stay put.'],
    ['ragnarok', 'Arsenal Ship', 'APX', 9, 10, 'BREAK', 1, 'Orbital Battleship', 'The last word in every argument.'],
  ];
  for (const [art, name, br, str, cost, kw, qty, sub, flavor] of U) add({ id: art, name, kind: 'unit', br, where: 'market', qty, cost, str, kw: kw || undefined, sub, art, flavor });

  // ── tactics (work this round) ─────────────────────────────────────────────
  const T = [
    ['airstrike', 'Air Strike', 4, 2, 'Pick one enemy unit here. It counts 0.', 'Paint the target. Step back.'],
    ['firemission', 'Fire Mission', 3, 2, 'Enemy units here get −2.', 'The whole hill disappears.'],
    ['smoke', 'Smoke Screen', 2, 2, 'No Land can be hit at this Front this round.', 'Can’t hit what you can’t see.'],
    ['mobility', 'Forced March', 3, 2, 'After the flip, you may move all your cards from one other Front to this Front.', 'Boots on, packs up, move out.'],
    ['intel', 'Intel Report', 3, 2, 'Draw 2 extra cards at the end of this round.', 'Read it. Burn it. Act on it.'],
    ['returnduty', 'Training Camp', 3, 3, 'After you buy, remove up to 2 other cards in your Supply pile from the game.', 'Sweat now, bleed less later.'],
    ['backup', 'Rally Cry', 4, 2, 'Your units on every Front get +1.', 'For home! For each other!'],
    ['nightops', 'Night Raid', 4, 2, 'If you win here, you hit their Land, no matter how much you won by.', 'In and out before the flare dies.'],
    ['rebuild', 'Repair Crews', 3, 2, 'At the end of this round, turn your Land here upright.', 'Patch it, prop it, hold it.'],
    ['camo', 'Camouflage', 3, 2, 'Enemy units here can’t count double.', 'Now you see us. Now you don’t.'],
    ['emp', 'EMP Burst', 3, 2, 'Enemy Tactics here do nothing.', 'Every screen goes dark at once.'],
  ];
  for (const [art, name, cost, qty, text, flavor] of T) add({ id: art, name, kind: 'tactic', where: 'market', qty, cost, art, text, flavor });

  // ── fortifications (built on one of your Lands; never in your deck) ───────
  const F = [
    ['pillbox', 'Bunker', 4, 2, { def: 2 }, 'Your Land here has +2 Defense.', 'Three feet of concrete says no.'],
    ['casemate', 'Gun Casemate', 6, 2, { fstr: 2 }, 'Strength 2 at this Front every round.', 'Dug in, sighted in, never leaving.'],
    ['flak', 'Flak Battery', 4, 1, { neg: 'AIR' }, 'Enemy Air units here get −2.', 'Every bullet fills the sky.'],
    ['torpedo', 'Torpedo Station', 4, 1, { neg: 'NAV' }, 'Enemy Naval units here get −2.', 'The harbor bites.'],
    ['jammermast', 'Jammer Mast', 4, 1, { neg: 'CYB' }, 'Enemy Cyber units here get −2.', 'Static on every channel.'],
    ['laserstation', 'Laser Station', 4, 1, { neg: 'SPC' }, 'Enemy Space units here get −2.', 'It blinds what it can’t reach.'],
    ['trenchline', 'Trench Line', 4, 1, { neg: 'INF' }, 'Enemy Infantry here get −2.', 'Slow them down. Then stop them.'],
    ['trackingdish', 'Tracking Station', 5, 1, { move: 1 }, 'After the flip, you may move one of your cards from another Front to this Front.', 'Nothing moves that we don’t see.'],
    ['medevac', 'Field Hospital', 5, 1, { draw: 1 }, 'Draw 1 extra card at the end of every round.', 'Patched up and back by morning.'],
    ['railbastion', 'Command Post', 7, 1, { glob: 1 }, 'Your units on every Front get +1.', 'One voice. Every unit hears it.'],
  ];
  for (const [art, name, cost, qty, fx, text, flavor] of F) add({ id: art, name, kind: 'fort', where: 'market', qty, cost, art, fx, text, flavor, fstr: fx.fstr });

  // ── lands ────────────────────────────────────────────────────────────────
  const L = [
    ['projectcenter', 'High Command', 8, null, 'The heart of the nation. Hardest to break.'],
    ['desertstorm', 'Oil Fields', 4, 'sup2', '+2 Supply every round.'],
    ['openocean', 'Fishing Coast', 5, 'sup1', '+1 Supply every round.'],
    ['navalyard', 'Naval Yard', 5, 'draw1', 'Draw 1 extra card at the end of every round.'],
    ['highground', 'Orbital Relay', 5, 'move1', 'After the flip, you may move one of your cards from another Front to this Front.'],
    ['urbanruins', 'City Ruins', 6, 'tiewin', 'If this Front is a tie, you win it.'],
    ['mountainpass', 'Mountain Pass', 6, 'neg:ARM', 'Enemy Armor here get −2.'],
    ['barracks', 'Barracks', 6, 'plus:INF', 'Your Infantry here get +1.'],
    ['airfield', 'Airfield', 6, 'plus:AIR', 'Your Air units here get +1.'],
    ['signalcenter', 'Signal Center', 6, 'plus:CYB', 'Your Cyber units here get +1.'],
    ['launchcomplex', 'Launch Complex', 6, 'plus:SPC', 'Your Space units here get +1.'],
    ['blacksite', 'Black Site', 6, 'plus:SOF', 'Your Spec Ops units here get +1.'],
  ];
  for (const [art, name, def, perk, text] of L) add({ id: art, name, kind: 'land', where: 'land', def, perk, art, text });

  // ── the invasion (solo / co-op enemy): str = 1–2 players, str4 = 3–4 players ─
  const inv = (o) => add({ kind: 'invader', where: 'invader', ...o });
  inv({ id: 'i-veil', name: 'Static Veil', br: 'CYB', str: 2, str4: 4, wave: 1, front: 'L', art: 'blackout', text: 'Your Land here has −1 Defense.' });
  inv({ id: 'i-pulse', name: 'Pulsebreaker', br: 'CYB', str: 2, str4: 3, wave: 1, front: 'R', art: 'shockwave', text: 'Your Tactics here do nothing.' });
  inv({ id: 'i-warhead', name: 'Warhead Crew', br: 'INF', str: 2, str4: 4, wave: 1, front: 'C', art: 'warhead' });
  inv({ id: 'i-razor', name: 'Nightrazor', br: 'AIR', str: 2, str4: 4, wave: 1, front: 'L', art: 'blackbird' });
  inv({ id: 'i-scorch', name: 'Scorcher', br: 'CYB', str: 3, str4: 5, wave: 1, front: 'C', art: 'scorcher' });
  inv({ id: 'i-wall', name: 'Wallbreakers', br: 'INF', str: 3, str4: 5, wave: 1, front: 'R', art: 'demolisher' });
  inv({ id: 'i-razor2', name: 'Nightrazor', br: 'AIR', str: 2, str4: 4, wave: 1, front: 'R', art: 'blackbird', hard: true });
  inv({ id: 'i-warhead2', name: 'Warhead Crew', br: 'INF', str: 2, str4: 4, wave: 1, front: 'L', art: 'warhead', hard: true });
  inv({ id: 'i-melt', name: 'Meltdown', br: 'ARM', str: 4, str4: 8, wave: 2, front: 'C', art: 'meltdown', kw: 'BREAK' });
  inv({ id: 'i-ghost', name: 'Poltergeist', br: 'NAV', str: 3, str4: 7, wave: 2, front: 'L', art: 'poltergeist' });
  inv({ id: 'i-ghost2', name: 'Poltergeist', br: 'NAV', str: 3, str4: 7, wave: 2, front: 'R', art: 'poltergeist' });
  inv({ id: 'i-silo', name: 'Missile Silo', br: 'SPC', str: 3, str4: 6, wave: 2, front: 'C', art: 'silo', kw: 'BARRAGE' });
  inv({ id: 'i-lance', name: 'Solar Lance', br: 'SPC', str: 3, str4: 6, wave: 2, front: 'L', art: 'heliosup', kw: 'SNIPE' });
  inv({ id: 'i-hyper', name: 'Hyperion', br: 'AIR', str: 4, str4: 8, wave: 2, front: 'R', art: 'hyperion' });
  inv({ id: 'i-melt2', name: 'Meltdown', br: 'ARM', str: 4, str4: 8, wave: 2, front: 'L', art: 'meltdown' });
  inv({ id: 'i-wall2', name: 'Wallbreakers', br: 'INF', str: 3, str4: 7, wave: 2, front: 'R', art: 'demolisher' });
  inv({ id: 'i-ash', name: 'Ashfall', br: 'ARM', str: 8, str4: 12, wave: 3, front: 'C', art: 'fallout', kw: 'BREAK' });
  inv({ id: 'i-tsunami', name: 'Tsunami', br: 'NAV', str: 7, str4: 11, wave: 3, front: 'R', art: 'tsunami' });
  inv({ id: 'i-skybane', name: 'Skybane', br: 'AIR', str: 7, str4: 11, wave: 3, front: 'L', art: 'cataclysm', kw: 'MOBILE' });
  inv({ id: 'i-hyper2', name: 'Hyperion Wing', br: 'AIR', str: 6, str4: 10, wave: 3, front: 'C', art: 'hyperion', kw: 'SNIPE' });
  inv({ id: 'i-legion', name: 'Siege Legion', br: 'INF', str: 7, str4: 11, wave: 3, front: 'L', art: 'demolisher' });
  inv({ id: 'i-scorch3', name: 'Grand Scorcher', br: 'CYB', str: 6, str4: 10, wave: 3, front: 'R', art: 'scorcher' });
  inv({ id: 'i-tsunami2', name: 'Tsunami', br: 'NAV', str: 7, str4: 11, wave: 3, front: 'R', art: 'tsunami', hard: true });
  inv({ id: 'i-skybane2', name: 'Skybane', br: 'AIR', str: 8, str4: 12, wave: 3, front: 'C', art: 'cataclysm', kw: 'MOBILE', hard: true });
  inv({ id: 'i-overlord', name: 'Doomsday', br: 'APX', str: 10, str4: 15, wave: 4, front: 'C', art: 'doomsday', kw: 'BREAK', kw2: 'MOBILE', mobile: true, text: 'Every other invader gets +1.' });

  const IKW = {
    BREAK: ['BREAKTHROUGH', 'If invaders win here, your Land is hit.'],
    SNIPE: ['SNIPE', 'Your strongest unit here counts 0.'],
    BARRAGE: ['BARRAGE', 'Your units here get −1.'],
    MOBILE: ['MOBILE', 'After you place, it moves to your weakest Front.'],
  };

  add({ id: 'command', name: 'Command', kind: 'command', where: 'command', art: 'orders', text: 'You move first and buy first. At the end of the round, pass this card to the left.' });

  const byId = {};
  for (const c of C) byId[c.id] = c;
  const beats = (a, b) => !!(BR[a] && BR[a].beats.includes(b));
  const SO = { GAME, KW, IKW, BR, WHEEL, APEX_TEXT, CARDS: C, byId, beats };
  if (typeof module !== 'undefined' && module.exports) module.exports = SO;
  else root.SO = SO;
})(typeof window !== 'undefined' ? window : globalThis);
