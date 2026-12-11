// regions.js — the seeded mountain pass: nine connected regions, each a
// generated ASCII map with its own terrain, dangers and gear. Generation is
// deterministic from the run seed, carves a guaranteed way through, and then
// dresses the region in its theme: pines, scree, a chasm, meltwater, darkness,
// ice, wind and the summit shrine.

import { regionRng } from './rng.js';
import { gearPlan } from './gear.js';

export const MAP_W = 46;
export const MAP_H = 21;

export const REGION_DEFS = [
  { name: 'Trailhead Gate', theme: 'gate', dark: false, cold: false, wind: false, hint: 'The clue stone ? by the Gate tells the whole quest. Read it (stand on it, press G).' },
  { name: 'Pine Slope', theme: 'pines', dark: false, cold: false, wind: false, hint: 'Pines T give cover. Gear caches hide in side pockets: Rope & and an Ice Axe A wait here.' },
  { name: 'Scree Shelf', theme: 'scree', dark: false, cold: false, wind: false, hint: 'Rams charge in straight lines — step off the red line. Scree slows hunters; pits end pushes.' },
  { name: 'The Chasm', theme: 'chasm', dark: false, cold: false, wind: false, hint: 'The bridge wants Rope &; the north ledge is ice. Crampons v wait on this west shelf.' },
  { name: 'Meltwater Falls', theme: 'falls', dark: false, cold: false, wind: false, hint: 'Slingers throw across the water: boulders ^ break their sight. Torch i and Cloak ( caches here.' },
  { name: 'The Dark Hollow', theme: 'hollow', dark: true, cold: false, wind: false, hint: 'Darkness: a Torch i sees far and slows shades. Without it you see only 3 tiles.' },
  { name: 'Icefall', theme: 'icefall', dark: false, cold: true, wind: false, hint: 'Ice slides you — Crampons v stop the slide. Cold bites 1 HP every 8 turns without a Cloak (.' },
  { name: 'Wind Ridge', theme: 'ridge', dark: false, cold: true, wind: true, hint: 'Gusts shove everything west every 4 turns. Bramble " burns with Oil % or cuts with an Axe A.' },
  { name: 'Summit Shrine', theme: 'summit', dark: false, cold: true, wind: false, hint: 'The Summit Shrine. Finish the quest here, then cross the changed pass back to the Gate +.' },
];

/** Tiles no one can stand on, whatever they carry. */
const SOLID = new Set(['#', '^', 'T', 'X', ' ']);

export function tileAt(region, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return '#';
  return region.grid[y][x];
}

export function setTile(region, x, y, tile) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return;
  region.grid[y][x] = tile;
}

/** Can a traveller with this gear stand on the tile? The bridge asks for Rope. */
export function passable(region, x, y, gearIds) {
  const tile = tileAt(region, x, y);
  if (SOLID.has(tile)) return false;
  if (tile === '-') return gearIds.includes('rope');
  return true;
}

/** Tiles that stop a slinger's stone: rock, boulders and pines give cover. */
export function blocksSight(region, x, y) {
  const tile = tileAt(region, x, y);
  return tile === '#' || tile === '^' || tile === 'T' || tile === 'X';
}

/** Bresenham line of sight between two tiles. */
export function hasLineOfSight(region, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0);
  let dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (let guard = 0; guard < 200; guard += 1) {
    if (x === x1 && y === y1) return true;
    if (!(x === x0 && y === y0) && blocksSight(region, x, y)) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
  return false;
}

/** Breadth-first path over passable tiles; returns steps after `from`, or null. */
export function bfsPath(region, from, to, gearIds, extraBlocked) {
  const key = (x, y) => y * MAP_W + x;
  const prev = new Map();
  const seen = new Set([key(from.x, from.y)]);
  const queue = [{ x: from.x, y: from.y }];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) {
      const path = [];
      let node = cur;
      while (!(node.x === from.x && node.y === from.y)) {
        path.unshift(node);
        node = prev.get(key(node.x, node.y));
      }
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (seen.has(key(nx, ny))) continue;
      if (!passable(region, nx, ny, gearIds)) continue;
      if (extraBlocked && extraBlocked.has(key(nx, ny)) && !(nx === to.x && ny === to.y)) continue;
      seen.add(key(nx, ny));
      prev.set(key(nx, ny), cur);
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

function carve(region, x, y, tile = '.') {
  if (x > 0 && y > 0 && x < MAP_W - 1 && y < MAP_H - 1) region.grid[y][x] = tile;
}

function carveRoom(region, x, y, w, h) {
  for (let yy = y; yy < y + h; yy += 1) {
    for (let xx = x; xx < x + w; xx += 1) carve(region, xx, yy);
  }
  return { x: x + Math.floor(w / 2), y: y + Math.floor(h / 2) };
}

function carveCorridor(region, a, b) {
  let { x, y } = a;
  while (x !== b.x) { carve(region, x, y); carve(region, x, y + 1); x += Math.sign(b.x - x); }
  while (y !== b.y) { carve(region, x, y); carve(region, x + 1, y); y += Math.sign(b.y - y); }
  carve(region, x, y);
}

/** Every tile reachable from `from` with the given gear (BFS flood). */
export function reachableSet(region, from, gearIds) {
  const seen = new Set([from.y * MAP_W + from.x]);
  const queue = [{ x: from.x, y: from.y }];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (seen.has(ny * MAP_W + nx)) continue;
      if (!passable(region, nx, ny, gearIds)) continue;
      seen.add(ny * MAP_W + nx);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

/**
 * Guarantee the way through after dressing: scatter can drop a boulder on
 * the only path, so if entry cannot reach the exit (or the summit vault)
 * with no gear at all, carve the missing link. The Chasm repairs through
 * its ledge and bridge, never by filling the chasm in.
 */
function repairConnectivity(region, index) {
  const from = { x: 3, y: region.entry.y };
  if (index === 3) {
    const bridgeY = region.bridgeY || region.entry.y;
    for (let x = 20; x <= 25; x += 1) setTile(region, x, bridgeY, '-');
    for (let x = 19; x <= 26; x += 1) setTile(region, x, 3, x >= 21 && x <= 24 ? '=' : '.');
    carveCorridor(region, from, { x: 19, y: 3 });
    carveCorridor(region, { x: 26, y: 3 }, region.exit);
    carveCorridor(region, from, { x: 19, y: bridgeY });
    carveCorridor(region, { x: 26, y: bridgeY }, region.exit);
    setTile(region, 19, bridgeY, '.');
    setTile(region, 26, bridgeY, '.');
    for (let x = 20; x <= 25; x += 1) setTile(region, x, bridgeY, '-');
    return;
  }
  if (region.exit && !bfsPath(region, from, region.exit, [])) {
    carveCorridor(region, from, region.exit);
  }
  if (index === 8 && region.vault) {
    const vx = MAP_W - 12;
    const vy = 6;
    setTile(region, vx, vy + 4, 'X');
    setTile(region, vx, vy + 8, '"');
    setTile(region, vx - 1, vy + 8, '.');
    setTile(region, vx + 1, vy + 8, '.');
    if (!bfsPath(region, from, region.vault, [])) {
      carveCorridor(region, from, { x: vx - 2, y: vy + 8 });
      setTile(region, vx, vy + 8, '"');
      setTile(region, vx - 1, vy + 8, '.');
      setTile(region, vx + 1, vy + 8, '.');
    }
  }
}

/** Corridor carving writes floor over anything: put the special tiles back. */
function assertSpecialTiles(region, index) {
  if (region.exit) setTile(region, region.exit.x, region.exit.y, '>');
  if (region.back) setTile(region, region.back.x, region.back.y, '<');
  if (region.gate) setTile(region, region.gate.x, region.gate.y, '+');
  if (index === 0) setTile(region, 3, region.entry.y - 1, '?');
}

function floorTiles(region, rng, minX = 1) {
  const out = [];
  for (let y = 1; y < MAP_H - 1; y += 1) {
    for (let x = minX; x < MAP_W - 1; x += 1) {
      if (region.grid[y][x] === '.') out.push({ x, y });
    }
  }
  return rng.shuffle(out);
}

function scatter(region, rng, tile, count, onlyOn = '.') {
  let placed = 0;
  for (const spot of floorTiles(region, rng)) {
    if (placed >= count) break;
    if (region.grid[spot.y][spot.x] !== onlyOn) continue;
    if (spot.x <= 3 || spot.x >= MAP_W - 3) continue;
    region.grid[spot.y][spot.x] = tile;
    placed += 1;
  }
  return placed;
}

/**
 * Generate one region of the pass. `questType` decides the summit objective
 * and the ward-stone placements; `returnPhase` applies the storm changes at
 * once for a region first entered on the way back.
 */
export function generateRegion(seed, index, questType, returnPhase = false) {
  const rng = regionRng(seed, index);
  const def = REGION_DEFS[index];
  const region = {
    index,
    name: def.name,
    dark: def.dark,
    cold: def.cold,
    wind: def.wind,
    grid: Array.from({ length: MAP_H }, () => Array(MAP_W).fill('#')),
    enemies: [],
    items: [],
    entry: { x: 2, y: 10 },
    exit: null,
    back: null,
    gate: null,
    changed: false,
    changes: [],
    hint: def.hint,
  };

  const midY = 9 + rng.int(0, 2);
  region.entry = { x: 2, y: midY };

  if (index === 3) buildChasm(region, rng);
  else buildStandard(region, rng, index);

  // Exits: onward east, back west; Region 1 holds the Gate home.
  if (index < 8) {
    region.exit = { x: MAP_W - 3, y: midY };
    carveCorridor(region, region.exit, { x: MAP_W - 8, y: midY });
    setTile(region, region.exit.x, region.exit.y, '>');
  }
  if (index === 0) {
    region.gate = { x: 1, y: midY };
    setTile(region, 1, midY, '+');
    setTile(region, 2, midY, '.');
    setTile(region, 3, midY - 1, '?');
    carve(region, 3, midY - 1, '?');
  } else {
    region.back = { x: 2, y: midY };
    setTile(region, 2, midY, '<');
  }

  dressRegion(region, rng, index, questType);
  repairConnectivity(region, index);
  assertSpecialTiles(region, index);
  placeItems(region, rng, index, questType);
  placeEnemies(region, rng, index, questType);

  if (returnPhase) applyReturnDelta(region, seed);
  return region;
}

function buildStandard(region, rng, index) {
  const midY = region.entry.y;
  // A winding main way from entry to the east, brushed two tiles wide.
  let x = 1;
  let y = midY;
  const pathPoints = [];
  while (x < MAP_W - 2) {
    carve(region, x, y);
    carve(region, x, y + 1);
    if (rng.chance(0.3)) carve(region, x, y - 1);
    pathPoints.push({ x, y });
    x += 1;
    if (rng.chance(0.35)) y += rng.pick([-1, 1]);
    y = Math.max(2, Math.min(MAP_H - 3, y));
  }
  carveCorridor(region, { x: MAP_W - 3, y }, { x: MAP_W - 3, y: midY });
  // Side rooms joined to the way: caches, lairs and shortcuts live here.
  const roomCount = index === 5 ? 5 : 4;
  for (let i = 0; i < roomCount; i += 1) {
    const w = rng.int(5, 9);
    const h = rng.int(3, 5);
    const rx = rng.int(3, MAP_W - 3 - w);
    const ry = rng.int(1, MAP_H - 2 - h);
    const centre = carveRoom(region, rx, ry, w, h);
    const anchor = pathPoints[rng.int(0, pathPoints.length - 1)];
    carveCorridor(region, centre, anchor);
  }
  if (index === 8) buildSummitVault(region, rng);
}

function buildSummitVault(region, rng) {
  // The shrine vault at the east end: a cracked-rock door for the Pickaxe,
  // and a bramble gap for the traveller who would rather pay in blood.
  const vx = MAP_W - 12;
  const vy = 6;
  carveRoom(region, vx, vy, 9, 9);
  for (let y = vy; y < vy + 9; y += 1) setTile(region, vx, y, '#');
  setTile(region, vx, vy + 4, 'X');
  setTile(region, vx, vy + 8, '"');
  setTile(region, vx - 1, vy + 8, '"');
  carveCorridor(region, { x: vx - 1, y: vy + 4 }, { x: vx - 6, y: vy + 4 });
  carveCorridor(region, { x: vx - 1, y: vy + 8 }, { x: vx - 6, y: vy + 8 });
  region.vault = { x: vx + 6, y: vy + 4 };
  void rng;
}

function buildChasm(region, rng) {
  const midY = region.entry.y;
  // West and east shelves, a chasm band between them, a rope bridge across
  // the middle and an icy ledge along the top for those without Rope.
  carveRoom(region, 1, 2, 19, MAP_H - 4);
  carveRoom(region, 26, 2, 19, MAP_H - 4);
  for (let y = 1; y < MAP_H - 1; y += 1) {
    for (let x = 20; x <= 25; x += 1) setTile(region, x, y, ' ');
  }
  for (let x = 20; x <= 25; x += 1) setTile(region, x, midY, '-');
  for (let x = 19; x <= 26; x += 1) {
    setTile(region, x, 3, x >= 21 && x <= 24 ? '=' : '.');
  }
  region.bridgeY = midY;
  // Rocky shelves: boulders for cover and a ram's crash, scree underfoot.
  scatter(region, rng, '^', 6);
  scatter(region, rng, ',', 10);
  scatter(region, rng, '#', 8);
  carveCorridor(region, { x: 19, y: midY }, region.entry);
  carveCorridor(region, { x: 26, y: midY }, { x: MAP_W - 3, y: midY });
  setTile(region, 19, midY, '.');
  setTile(region, 26, midY, '.');
}

function dressRegion(region, rng, index, questType) {
  switch (index) {
    case 0:
      scatter(region, rng, 'T', 8);
      scatter(region, rng, ',', 6);
      break;
    case 1:
      scatter(region, rng, 'T', 16);
      scatter(region, rng, '^', 4);
      scatter(region, rng, ',', 8);
      break;
    case 2:
      scatter(region, rng, ',', 40);
      scatter(region, rng, '^', 7);
      scatter(region, rng, '=', 6);
      // Two scree pits: ground a push can end a fight on.
      for (let p = 0; p < 2; p += 1) {
        const spots = floorTiles(region, rng, 10).filter((s) => s.x > 12 && s.x < MAP_W - 8);
        const pit = spots[0];
        if (pit) { setTile(region, pit.x, pit.y, ' '); setTile(region, pit.x + 1, pit.y, ' '); }
      }
      break;
    case 4: {
      // The meltwater river: three stepping stones, slingers beyond.
      for (let y = 1; y < MAP_H - 1; y += 1) {
        for (let x = 21; x <= 23; x += 1) setTile(region, x, y, '~');
      }
      for (const y of [5, 10, 15]) setTile(region, 22, y, '.');
      setTile(region, 21, 10, '.');
      setTile(region, 23, 10, '.');
      region.steppingStones = [{ x: 22, y: 5 }, { x: 22, y: 10 }, { x: 22, y: 15 }];
      scatter(region, rng, '^', 5);
      scatter(region, rng, ',', 8);
      for (const stone of region.steppingStones) setTile(region, stone.x, stone.y, '.');
      setTile(region, 21, 10, '.');
      setTile(region, 23, 10, '.');
      break;
    }
    case 5:
      scatter(region, rng, '^', 5);
      scatter(region, rng, 'X', 2);
      break;
    case 6:
      scatter(region, rng, '=', 90);
      scatter(region, rng, '^', 5);
      scatter(region, rng, ',', 10);
      break;
    case 7:
      scatter(region, rng, '"', 26);
      scatter(region, rng, '^', 8);
      scatter(region, rng, ',', 10);
      break;
    case 8:
      scatter(region, rng, '=', 20);
      scatter(region, rng, '^', 4);
      scatter(region, rng, '"', 8);
      break;
    default:
      break;
  }
  void questType;
}

function placeItems(region, rng, index, questType) {
  // Items only ever wait on tiles the traveller can actually reach.
  const reach = reachableSet(region, { x: 3, y: region.entry.y }, []);
  const spots = floorTiles(region, rng, 6).filter(
    (s) => reach.has(s.y * MAP_W + s.x) && Math.abs(s.x - region.entry.x) + Math.abs(s.y - region.entry.y) > 7,
  );
  const take = () => spots.pop();
  const plan = gearPlan(questType)[index + 1] || [];
  for (const gearId of plan) {
    // Chasm gear waits on the west shelf, before the crossing it helps with.
    const spot = index === 3 ? spots.find((s) => s.x < 20) : take();
    if (spot) {
      region.items.push({ kind: 'gear', id: gearId, x: spot.x, y: spot.y });
      spots.splice(spots.indexOf(spot), 1);
    }
  }
  if (index !== 0 && rng.chance(0.85)) {
    const spot = take();
    if (spot) region.items.push({ kind: 'potion', id: 'potion', x: spot.x, y: spot.y });
  }
  if ([0, 1, 3, 5].includes(index)) {
    const spot = take();
    if (spot) region.items.push({ kind: 'stones', id: 'stones', x: spot.x, y: spot.y });
  }
  if (index === 0) {
    const near = floorTiles(region, rng, 4).filter(
      (s) => reach.has(s.y * MAP_W + s.x) && Math.abs(s.x - 3) + Math.abs(s.y - region.entry.y) <= 5,
    );
    const spot = near[0] || { x: 5, y: region.entry.y };
    region.items.push({ kind: 'potion', id: 'potion', x: spot.x, y: spot.y });
  }
  // Quest objectives.
  if (questType === 'curse' && [4, 6].includes(index)) {
    const spot = take();
    if (spot) region.items.push({ kind: 'ward', id: 'ward', x: spot.x, y: spot.y });
  }
  if (index === 8) {
    const vault = region.vault || { x: MAP_W - 6, y: 10 };
    if (questType === 'relic') region.items.push({ kind: 'relic', id: 'relic', x: vault.x, y: vault.y });
    if (questType === 'curse') region.items.push({ kind: 'ward', id: 'ward', x: vault.x, y: vault.y });
    if (questType === 'beast') region.items.push({ kind: 'den', id: 'den', x: vault.x, y: vault.y });
  }
}

const ENEMY_TABLE = {
  0: ['crow'],
  1: ['wolf', 'wolf', 'crow'],
  2: ['ram', 'ram'],
  3: ['ram', 'slinger'],
  4: ['slinger', 'slinger', 'wolf'],
  5: ['shade', 'shade', 'shade'],
  6: ['yeti', 'ram'],
  7: ['slinger', 'wolf', 'ram'],
  8: ['yeti'],
};

function placeEnemies(region, rng, index, questType) {
  const reach = reachableSet(region, { x: 3, y: region.entry.y }, []);
  const spots = floorTiles(region, rng, 8).filter(
    (s) => reach.has(s.y * MAP_W + s.x) && Math.abs(s.x - region.entry.x) + Math.abs(s.y - region.entry.y) > 9,
  );
  const types = ENEMY_TABLE[index].slice();
  if (index === 8 && questType === 'beast') types.push('beast');
  // Hunters start spread out, so fights begin one at a time and packs form
  // only if the traveller lets them converge.
  const chosen = [];
  types.forEach((type, i) => {
    const spot = spots.find((s) => chosen.every((c) => Math.abs(c.x - s.x) + Math.abs(c.y - s.y) >= 7)) || spots[i * 3] || spots[spots.length - 1 - i];
    if (!spot) return;
    chosen.push(spot);
    region.enemies.push({
      id: `${index}-${type}-${i}`,
      type,
      x: spot.x,
      y: spot.y,
      hp: 0, // filled by enemies.js spawn stats in state.js
      intent: null,
      stunned: 0,
      fleeing: 0,
      cooldown: 0,
      alive: true,
    });
  });
}

/**
 * The storm's edits to a region on the way back: rockfalls, risen water,
 * spreading ice and new hunters. Applied once, when the quest is done.
 */
export function applyReturnDelta(region, seed) {
  if (region.changed) return;
  region.changed = true;
  const rng = makeReturnRng(seed, region.index);
  const addEnemy = (type) => {
    const spots = floorTiles(region, rng, 10);
    const spot = spots[0];
    if (!spot) return;
    region.enemies.push({
      id: `${region.index}-storm-${type}-${region.enemies.length}`,
      type, x: spot.x, y: spot.y, hp: 0, intent: null, stunned: 0, fleeing: 0, cooldown: 0, alive: true, storm: true,
    });
  };
  switch (region.index) {
    case 1:
      addEnemy('wolf'); addEnemy('wolf');
      scatter(region, rng, 'T', 3);
      break;
    case 2:
      scatter(region, rng, '=', 26);
      addEnemy('ram');
      break;
    case 3: {
      // Rockfall on the bridge: Pickaxe clears it, the ledge goes around.
      setTile(region, 22, region.bridgeY, 'X');
      setTile(region, 23, region.bridgeY, 'X');
      for (let x = 19; x <= 26; x += 1) setTile(region, x, 3, '=');
      addEnemy('wolf');
      break;
    }
    case 4:
      if (region.steppingStones) {
        setTile(region, region.steppingStones[0].x, region.steppingStones[0].y, '~');
        setTile(region, region.steppingStones[2].x, region.steppingStones[2].y, '~');
      }
      addEnemy('slinger');
      break;
    case 5:
      region.darkRadiusPenalty = 2;
      addEnemy('shade');
      break;
    case 6:
      scatter(region, rng, '=', 30);
      region.coldFaster = true;
      break;
    case 7:
      region.windEvery = 3;
      scatter(region, rng, '"', 12);
      break;
    default:
      break;
  }
  // The storm may block the old way, never every way: repair the link home.
  const home = region.index === 0 ? region.gate : region.back;
  const from = region.exit ? { x: region.exit.x - 1, y: region.entry.y } : { x: 3, y: region.entry.y };
  if (region.index === 3) {
    for (let x = 19; x <= 26; x += 1) setTile(region, x, 3, '=');
  } else if (home && !bfsPath(region, from, home, [])) {
    carveCorridor(region, from, home);
  }
  assertSpecialTiles(region, region.index);
}

function makeReturnRng(seed, index) {
  return regionRng(`${seed}:return`, index);
}
