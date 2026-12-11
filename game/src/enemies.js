// enemies.js — the pass's hunters and their readable intents.
// Every enemy shows what it will do next turn, and every ordinary encounter
// is a choice: step off the charge line, push the wolf toward the pit, break
// the slinger's line of sight, brace for the bite, or spend a stone. The
// intent panel names the counter, so the tactic is legible at a glance.

import { bfsPath, hasLineOfSight, passable, tileAt, MAP_W } from './regions.js';
import { hasGear } from './gear.js';

export const ENEMIES = {
  wolf: {
    type: 'wolf', name: 'Wolf', glyph: 'w', colour: '#c9a86a', hp: 4, dmg: 2,
    desc: 'Hunts in packs: flanked bites hurt +1. Fears a raised Torch.',
    counter: 'Brace, push it toward a pit, or raise the Torch [3].',
  },
  ram: {
    type: 'ram', name: 'Ram', glyph: 'r', colour: '#d8d2c4', hp: 5, dmg: 3,
    desc: 'Charges in a straight line when it lines up with you.',
    counter: 'Step off the red line: it crashes into rock and stuns itself.',
  },
  slinger: {
    type: 'slinger', name: 'Slinger', glyph: 'a', colour: '#e08a5a', hp: 3, dmg: 2,
    desc: 'Throws stones from range, every third turn, in clear sight.',
    counter: 'Break its sight line behind ^ rock, or close in fast.',
  },
  shade: {
    type: 'shade', name: 'Shade', glyph: 's', colour: '#8f7fd8', hp: 3, dmg: 1,
    desc: 'Fast in darkness, drains warmth. Torchlight drives it back.',
    counter: 'Keep it in torchlight; a Salt Charm halves its drain.',
  },
  yeti: {
    type: 'yeti', name: 'Yeti', glyph: 'Y', colour: '#eef4ff', hp: 10, dmg: 3,
    desc: 'Slow and huge. Slams the 3x3 around itself, friend or foe.',
    counter: 'Leave the marked square; let its slam hit its own side.',
  },
  crow: {
    type: 'crow', name: 'Crow', glyph: 'c', colour: '#7f8ea3', hp: 2, dmg: 0,
    desc: 'Steals a potion or your stones, then flees for the edge.',
    counter: 'Throw a stone [T], or corner it before it reaches the edge.',
  },
  beast: {
    type: 'beast', name: 'Great Beast', glyph: 'B', colour: '#ff6b5e', hp: 14, dmg: 4,
    desc: 'The summit terror. Charges like a ram, swipes like a yeti.',
    counter: 'Oil [2] on its den drives it out; or fight with Axe and potions.',
  },
};

export function spawnStats(enemy) {
  enemy.hp = ENEMIES[enemy.type].hp;
  return enemy;
}

export function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function adjacent(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1 && !(a.x === b.x && a.y === b.y);
}

function chargeLine(region, enemy, player) {
  if (enemy.x !== player.x && enemy.y !== player.y) return null;
  const dx = Math.sign(player.x - enemy.x);
  const dy = Math.sign(player.y - enemy.y);
  const dist = Math.abs(player.x - enemy.x) + Math.abs(player.y - enemy.y);
  if (dist < 2 || dist > 6) return null;
  const tiles = [];
  let x = enemy.x;
  let y = enemy.y;
  for (let i = 0; i < 7; i += 1) {
    x += dx; y += dy;
    const tile = tileAt(region, x, y);
    if (tile === '#' || tile === '^' || tile === 'T' || tile === 'X') break;
    tiles.push({ x, y });
    if (x === player.x && y === player.y) return { dx, dy, tiles };
  }
  return null;
}

function slamTiles(enemy) {
  const tiles = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue;
      tiles.push({ x: enemy.x + dx, y: enemy.y + dy });
    }
  }
  return tiles;
}

/**
 * Decide what an enemy will do on the next enemy turn, and say it plainly.
 * The returned intent is what the panel prints and what combat executes.
 */
export function computeIntent(state, region, enemy) {
  const player = state.player;
  const def = ENEMIES[enemy.type];
  if (!enemy.alive) return null;
  if (enemy.stunned > 0) {
    return { kind: 'stunned', label: 'STUNNED', detail: `${def.name} is stunned — strike it now, free.`, tiles: [] };
  }
  if (enemy.fleeing > 0) {
    return { kind: 'flee', label: 'FLEEING', detail: `${def.name} flees — chase it or let it go.`, tiles: [] };
  }
  const dist = manhattan(enemy, player);
  const near = adjacent(enemy, player);
  const torchLit = hasGear(player, 'torch');
  // Hunters prowl until they notice you (within 9 tiles, or once hurt), so
  // encounters stay local: you choose when and where each fight happens.
  if (dist <= 9) enemy.aware = true;
  if (!enemy.aware) {
    return { kind: 'idle', label: 'PROWLS (unaware)', detail: 'It has not seen you. Approach on your terms, throw a stone, or slip past.', tiles: [] };
  }

  switch (enemy.type) {
    case 'wolf': {
      if (enemy.hp <= 1) {
        return { kind: 'flee', label: 'WOUNDED — FLEES', detail: 'Hurt wolves break off. Finish it with a stone, or take the free turn.', tiles: [] };
      }
      if (torchLit && state.torchRaised && dist <= 3) {
        return { kind: 'flee', label: 'SHIES FROM TORCH', detail: 'The raised Torch holds the wolf off this turn.', tiles: [] };
      }
      if (near) {
        const flanked = region.enemies.some((e) => e !== enemy && e.alive && e.type === 'wolf' && adjacent(e, player));
        return { kind: 'bite', label: flanked ? 'FLANK BITE 3' : 'BITE 2', detail: flanked ? 'Another wolf flanks you: this bite deals 3. Break the flank or brace.' : 'It will bite for 2. Brace [Space], push it, or kill it first.', tiles: [{ x: player.x, y: player.y }] };
      }
      return { kind: 'move', label: 'STALKS', detail: 'It circles toward your flank. Keep a wall at your back.', tiles: [] };
    }
    case 'ram':
    case 'beast': {
      const line = chargeLine(region, enemy, player);
      if (line) {
        return { kind: 'charge', label: `CHARGE ${def.dmg}`, detail: 'It charges along the red line. Step aside and it crashes; stay and take the hit.', dx: line.dx, dy: line.dy, tiles: line.tiles };
      }
      if (near) return { kind: 'bite', label: `SWIPE ${def.dmg}`, detail: 'Cornered, it swipes. Brace or step away.', tiles: [{ x: player.x, y: player.y }] };
      return { kind: 'move', label: 'LINES UP', detail: 'It is lining up a charge. Do not end your turn on its row or column.', tiles: [] };
    }
    case 'slinger': {
      const los = hasLineOfSight(region, enemy.x, enemy.y, player.x, player.y);
      if (enemy.cooldown <= 0 && los && dist <= 7) {
        return { kind: 'throw', label: 'THROW 2', detail: 'A stone is coming in clear sight. Move behind ^ rock or close in.', tiles: [{ x: player.x, y: player.y }] };
      }
      if (dist < 3) return { kind: 'move', label: 'BACKS OFF', detail: 'It keeps its range. Corner it against rock or water.', tiles: [] };
      return { kind: 'move', label: los ? 'AIMS' : 'SEEKS SIGHT', detail: los ? 'It aims: the throw comes next turn. Break the sight line now.' : 'Your cover works: it must move to see you.', tiles: [] };
    }
    case 'shade': {
      const lit = torchLit && dist <= 4;
      if (lit) return { kind: 'flee', label: 'FLEES LIGHT', detail: 'Torchlight drives it back. Keep the light between you.', tiles: [] };
      if (near) return { kind: 'bite', label: 'DRAIN 1+', detail: 'It drains warmth and stamina. Salt halves it; light ends it.', tiles: [{ x: player.x, y: player.y }] };
      return { kind: 'move', label: region.dark ? 'GLIDES (fast in dark)' : 'GLIDES', detail: 'It moves twice in darkness. A Torch slows it to one.', tiles: [] };
    }
    case 'yeti': {
      if (dist <= 2) {
        return { kind: 'slam', label: 'SLAM 3 (3x3)', detail: 'It slams the marked square — everything there takes 3, even its allies. Step out.', tiles: slamTiles(enemy) };
      }
      return { kind: 'move', label: 'LUMBERS', detail: 'Slow: it moves every second turn. Use the spare turn to reposition.', tiles: [] };
    }
    case 'crow': {
      if (enemy.carrying) return { kind: 'flee', label: 'FLEES WITH LOOT', detail: 'It has your goods and runs for the edge. Throw a stone [T] to stop it.', tiles: [] };
      if (near && (player.potions > 0 || player.stones > 0)) {
        return { kind: 'steal', label: 'STEAL', detail: 'It will snatch a potion or your stones. Strike it or step away.', tiles: [{ x: player.x, y: player.y }] };
      }
      return { kind: 'move', label: 'HOPS CLOSER', detail: 'It eyes your pack. Keep it at stone range.', tiles: [] };
    }
    default:
      return { kind: 'move', label: 'MOVES', detail: '', tiles: [] };
  }
}

/** Refresh every living enemy's intent (called after each enemy turn). */
export function refreshIntents(state, region) {
  for (const enemy of region.enemies) {
    enemy.intent = computeIntent(state, region, enemy);
  }
}

/** All tiles currently telegraphed as dangerous, for the map's red wash. */
export function dangerTiles(region) {
  const set = new Set();
  for (const enemy of region.enemies) {
    if (!enemy.alive || !enemy.intent) continue;
    for (const t of enemy.intent.tiles || []) set.add(t.y * MAP_W + t.x);
  }
  return set;
}

/**
 * One step of enemy movement toward (or away from) a target, by BFS over
 * tiles the enemy will accept: wolves and shades refuse water, nothing
 * willingly steps into a chasm.
 */
export function stepToward(state, region, enemy, target, flee = false) {
  const gear = enemy.type === 'wolf' || enemy.type === 'shade' ? [] : ['rope'];
  const blocked = new Set();
  for (const other of region.enemies) {
    if (other !== enemy && other.alive) blocked.add(other.y * MAP_W + other.x);
  }
  if (!flee) {
    const path = bfsPath(region, enemy, target, gear, blocked);
    if (!path || path.length === 0) return null;
    const step = path[0];
    if (step.x === state.player.x && step.y === state.player.y) return null;
    const tile = tileAt(region, step.x, step.y);
    if ((enemy.type === 'wolf' || enemy.type === 'shade') && tile === '~') return null;
    if (tile === '"') return null;
    return step;
  }
  let best = null;
  let bestScore = -Infinity;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const nx = enemy.x + dx;
    const ny = enemy.y + dy;
    if (!passable(region, nx, ny, gear)) continue;
    if (blocked.has(ny * MAP_W + nx)) continue;
    if (nx === state.player.x && ny === state.player.y) continue;
    const score = manhattan({ x: nx, y: ny }, target);
    if (score > bestScore) { bestScore = score; best = { x: nx, y: ny }; }
  }
  return best;
}
