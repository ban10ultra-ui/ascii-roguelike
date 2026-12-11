// shots.js — the four screenshot scenes. Each one stages a real mid-run state
// with the game's own rules (gear picked up, regions entered, the quest
// finished, the storm applied) so the frame is what play really looks like:
// the cover encounter, the gear-swap decision at the Chasm, the changed pass
// on the way back, and the run's outcome report.

import { tileAt, passable, MAP_W, MAP_H } from './regions.js';
import { spawnStats, refreshIntents } from './enemies.js';
import { addLog, checkQuestDone, endRun, ensureRegion, tryPickup } from './state.js';

function teleport(state, regionIndex, x, y) {
  state.regionIndex = regionIndex;
  state.visited.add(regionIndex);
  const region = ensureRegion(state, regionIndex);
  state.player.x = x;
  state.player.y = y;
  refreshIntents(state, region);
  return region;
}

function placeEnemy(state, region, type, x, y) {
  let enemy = region.enemies.find((e) => e.type === type && !e.placedForShot);
  if (!enemy) {
    enemy = { id: `shot-${type}-${region.enemies.length}`, type, x, y, hp: 0, intent: null, stunned: 0, fleeing: 0, cooldown: 0, alive: true };
    spawnStats(enemy);
    region.enemies.push(enemy);
  }
  enemy.x = x;
  enemy.y = y;
  enemy.alive = true;
  if (enemy.hp <= 0) spawnStats(enemy);
  enemy.stunned = 0;
  enemy.fleeing = 0;
  enemy.placedForShot = true;
  return enemy;
}

function clearOtherEnemies(region, keep) {
  for (const enemy of region.enemies) {
    if (!keep.includes(enemy)) enemy.alive = false;
  }
}

function stageCover(state) {
  // Region 3, Scree Shelf: a ram lining up its charge, a wolf at the flank,
  // a scree pit within pushing distance. The ordinary encounter, with choices.
  const region = ensureRegion(state, 2);
  let spot = null;
  outer:
  for (let y = 3; y < MAP_H - 3; y += 1) {
    for (let x = 6; x < MAP_W - 11; x += 1) {
      if (!passable(region, x, y, [])) continue;
      if (!passable(region, x + 4, y, [])) continue;
      if (!passable(region, x, y + 1, [])) continue;
      if (!passable(region, x - 1, y, [])) continue;
      const lineClear = [1, 2, 3].every((i) => !['#', '^', 'T', 'X'].includes(tileAt(region, x + i, y)));
      if (!lineClear) continue;
      let pitNear = false;
      for (let py = y - 3; py <= y + 3 && !pitNear; py += 1) {
        for (let px = x - 3; px <= x + 3; px += 1) {
          if (tileAt(region, px, py) === ' ') pitNear = true;
        }
      }
      if (!pitNear) continue;
      spot = { x, y };
      break outer;
    }
  }
  if (!spot) spot = { x: 14, y: region.entry.y };
  teleport(state, 2, spot.x, spot.y);
  const ram = placeEnemy(state, region, 'ram', spot.x + 4, spot.y);
  const wolf = placeEnemy(state, region, 'wolf', spot.x, spot.y + 1);
  const wolf2 = placeEnemy(state, region, 'wolf', spot.x - 1, spot.y);
  clearOtherEnemies(region, [ram, wolf, wolf2]);
  state.player.gear = ['rope', 'torch', 'axe'];
  state.player.potions = 2;
  state.player.stones = 3;
  state.player.hp = 16;
  state.player.stamina = 2;
  state.turn = 47;
  state.visited = new Set([0, 1, 2]);
  addLog(state, 'Region 3 of 9 — Scree Shelf. The ram paws the scree and lines up its charge.');
  addLog(state, 'A wolf circles to your flank. A scree pit gapes nearby — pushes end fights here.');
  refreshIntents(state, region);
}

function stageGear(state) {
  // Region 4, the Chasm: pack full, Rope on the ground, bridge ahead. Gear
  // gates danger, and carrying it means leaving something else behind.
  const region = ensureRegion(state, 3);
  const bridgeY = region.bridgeY || region.entry.y;
  teleport(state, 3, 19, bridgeY);
  state.player.gear = ['torch', 'cloak', 'axe'];
  state.player.potions = 2;
  state.player.stones = 2;
  state.player.hp = 18;
  state.turn = 63;
  state.visited = new Set([0, 1, 2, 3]);
  region.items = region.items.filter((it) => !(it.kind === 'gear' && it.id === 'rope'));
  region.items.push({ kind: 'gear', id: 'rope', x: 19, y: bridgeY });
  const ram = placeEnemy(state, region, 'ram', 28, bridgeY);
  clearOtherEnemies(region, [ram]);
  addLog(state, 'Region 4 of 9 — The Chasm. The rope bridge sags: without Rope & it will not hold.');
  addLog(state, 'A gear cache: Rope &. But your pack is full — something must stay behind.');
  tryPickup(state);
  refreshIntents(state, region);
}

function stageReturn(state) {
  // The quest done, the storm up: Region 4 again, bridge rockfallen, ledge
  // iced, a storm wolf waiting. The way back is not the way you came.
  for (let i = 0; i <= 8; i += 1) ensureRegion(state, i);
  state.relicCarried = true;
  checkQuestDone(state);
  const region = ensureRegion(state, 3);
  const bridgeY = region.bridgeY || region.entry.y;
  teleport(state, 3, 26, bridgeY);
  state.player.gear = ['rope', 'crampons', 'cloak'];
  state.player.potions = 1;
  state.player.stones = 2;
  state.player.hp = 11;
  state.turn = 121;
  state.visited = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const wolf = placeEnemy(state, region, 'wolf', 18, bridgeY);
  const ram = placeEnemy(state, region, 'ram', 26, bridgeY - 3);
  clearOtherEnemies(region, [wolf, ram]);
  addLog(state, 'RETURN — Region 4 of 9, The Chasm. Rockfall X blocks the rope bridge you crossed.');
  addLog(state, 'The ledge is sheet ice now. Crampons, a Pickaxe, or a brave slide: choose.');
  refreshIntents(state, region);
}

function stageEnd(state) {
  // The run's outcome: relic recovered, changed pass crossed, Gate reached.
  for (let i = 0; i <= 8; i += 1) ensureRegion(state, i);
  state.relicCarried = true;
  checkQuestDone(state);
  teleport(state, 0, 2, ensureRegion(state, 0).entry.y);
  // Stats from a real tactical-bot playthrough of seed 3 (full winning run).
  state.player.gear = ['cloak', 'crampons', 'pickaxe'];
  state.player.hp = 12;
  state.turn = 810;
  state.visited = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  state.stats.kills = 23;
  state.stats.pushes = 6;
  endRun(state, 'won');
}

/** Set `state` to the named screenshot scene (cover, gear, return, end). */
export function stageShot(name, state) {
  if (name === 'gear') stageGear(state);
  else if (name === 'return') stageReturn(state);
  else if (name === 'end') stageEnd(state);
  else stageCover(state);
  return state;
}
