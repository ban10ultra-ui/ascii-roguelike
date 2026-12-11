// combat.js — turns, tactics and consequences.
// The player acts, then every enemy executes the intent it showed. Ordinary
// encounters are choices, not dice: step off a charge line and the ram
// crashes; push a wolf toward a pit instead of trading bites; brace and let
// the flank break; spend a stone, a potion or a turn of torchlight. Terrain
// fights too: ice slides, water refuses wolves, boulders eat thrown stones.

import { tileAt, passable, hasLineOfSight, setTile, MAP_W, MAP_H } from './regions.js';
import { ENEMIES, adjacent, manhattan, refreshIntents, stepToward } from './enemies.js';
import { hasGear } from './gear.js';
import { addLog, currentRegion, damagePlayer, endRun, enterRegion, tryPickup, tryBreakRock, checkGate, checkQuestDone, resolveSwap } from './state.js';
import { makeRng } from './rng.js';

function combatRng(state) {
  if (!state.combatRng) state.combatRng = makeRng(`${state.seed}:combat`);
  return state.combatRng;
}

function enemyAt(region, x, y) {
  return region.enemies.find((e) => e.alive && e.x === x && e.y === y) || null;
}

function occupied(region, state, x, y) {
  if (state.player.x === x && state.player.y === y) return true;
  return enemyAt(region, x, y) !== null;
}

/** Slide an entity standing on ice in its direction of travel. */
function slideOnIce(state, region, entity, dx, dy, isPlayer) {
  if (isPlayer && hasGear(state.player, 'crampons')) return;
  let guard = 0;
  while (tileAt(region, entity.x, entity.y) === '=' && guard < 12) {
    guard += 1;
    const nx = entity.x + dx;
    const ny = entity.y + dy;
    const gear = isPlayer ? state.player.gear : ['rope'];
    if (!passable(region, nx, ny, gear)) break;
    if (occupied(region, state, nx, ny)) break;
    entity.x = nx;
    entity.y = ny;
  }
  if (guard > 0 && isPlayer) addLog(state, 'Ice! You slide. (Crampons v would stop this.)');
}

/** Hurt an enemy; death can break a wolf pack's nerve. */
export function damageEnemy(state, enemy, amount, cause) {
  if (!enemy.alive) return;
  enemy.aware = true;
  enemy.hp -= amount;
  const region = currentRegion(state);
  if (enemy.hp > 0) return;
  enemy.alive = false;
  state.stats.kills += 1;
  addLog(state, `${ENEMIES[enemy.type].name} ${cause}.`);
  if (enemy.type === 'crow' && enemy.carrying) {
    region.items.push({ kind: 'potion', id: 'potion', x: enemy.x, y: enemy.y });
    addLog(state, 'The crow drops what it stole.');
  }
  if (enemy.type === 'wolf') {
    for (const other of region.enemies) {
      if (other.alive && other.type === 'wolf' && manhattan(other, enemy) <= 3) {
        other.fleeing = 2;
        addLog(state, 'A wolf breaks and flees: the pack\'s nerve is gone.');
      }
    }
  }
  if (enemy.type === 'beast') {
    state.beastDriven = true;
    addLog(state, 'The great beast falls. The summit is quiet.');
    checkQuestDone(state);
  }
}

function strike(state, enemy) {
  const rng = combatRng(state);
  const axeBonus = hasGear(state.player, 'axe') ? 2 : 0;
  const dmg = 3 + rng.int(0, 1) + axeBonus + (enemy.stunned > 0 ? 1 : 0);
  addLog(state, `You strike the ${ENEMIES[enemy.type].name} for ${dmg}${enemy.stunned > 0 ? ' (stunned: +1)' : ''}.`);
  damageEnemy(state, enemy, dmg, 'falls to your strike');
}

function push(state, enemy, dx, dy) {
  const region = currentRegion(state);
  const def = ENEMIES[enemy.type];
  if (state.player.stamina < 1) {
    addLog(state, 'Too winded to push (stamina 0). Brace [Space] to recover.');
    return false;
  }
  if ((enemy.type === 'yeti' || enemy.type === 'beast') && enemy.stunned <= 0) {
    addLog(state, `The ${def.name} is too heavy to push. Stun it first — its own slam helps.`);
    return false;
  }
  state.player.stamina -= 1;
  state.stats.pushes += 1;
  const nx = enemy.x + dx;
  const ny = enemy.y + dy;
  const tile = tileAt(region, nx, ny);
  if (tile === ' ') {
    enemy.alive = false;
    state.stats.kills += 1;
    addLog(state, `You shove the ${def.name} into the pit. The mountain takes it.`);
    if (enemy.type === 'beast') { state.beastDriven = true; checkQuestDone(state); }
    return true;
  }
  const other = enemyAt(region, nx, ny);
  if (other) {
    addLog(state, `You shove the ${def.name} into the ${ENEMIES[other.type].name}: both reel (1 damage).`);
    damageEnemy(state, enemy, 1, 'falls in the shoving match');
    damageEnemy(state, other, 1, 'falls in the shoving match');
    return true;
  }
  if (!passable(region, nx, ny, ['rope'])) {
    addLog(state, `You slam the ${def.name} against the rock: 2 damage and stunned.`);
    damageEnemy(state, enemy, 2, 'falls against the rock');
    if (enemy.alive) enemy.stunned = Math.max(enemy.stunned, 1);
    return true;
  }
  enemy.x = nx;
  enemy.y = ny;
  addLog(state, `You push the ${def.name} back${tile === '=' ? ' — and the ice takes it sliding' : ''}.`);
  slideOnIce(state, region, enemy, dx, dy, false);
  if (tile === '~' && (enemy.type === 'wolf' || enemy.type === 'shade')) {
    damageEnemy(state, enemy, 2, 'is swept away by the meltwater');
    if (enemy.alive) enemy.fleeing = 2;
  }
  return true;
}

function movePlayer(state, dx, dy, wantPush) {
  const region = currentRegion(state);
  const player = state.player;
  const nx = player.x + dx;
  const ny = player.y + dy;
  const enemy = enemyAt(region, nx, ny);
  if (enemy) {
    if (wantPush) return push(state, enemy, dx, dy);
    strike(state, enemy);
    return true;
  }
  const tile = tileAt(region, nx, ny);
  if (tile === 'X') {
    const before = tileAt(region, nx, ny);
    tryBreakRock(state, nx, ny);
    return tileAt(region, nx, ny) !== before;
  }
  if (tile === '"') {
    if (hasGear(player, 'axe')) {
      setTile(region, nx, ny, '.');
      addLog(state, 'The Ice Axe cuts a path through the bramble.');
      player.x = nx; player.y = ny;
      return true;
    }
    player.x = nx; player.y = ny;
    addLog(state, 'Bramble tears at you (1 HP). An Axe A or Oil % would clear it.');
    damagePlayer(state, 1, 'bramble and blood loss');
    return true;
  }
  if (tile === ' ') {
    addLog(state, 'A chasm. Push something in, by all means — but do not step in yourself.');
    return false;
  }
  if (tile === '-' && !hasGear(player, 'rope')) {
    addLog(state, 'The rope bridge sags and groans: without Rope & it will not hold. The icy ledge (north) goes around.');
    return false;
  }
  if (!passable(region, nx, ny, player.gear)) {
    if (tile === '^') addLog(state, 'A boulder ^: solid cover. Slingers cannot throw past it; rams crash into it.');
    else if (tile === 'T') addLog(state, 'A pine T: solid cover against thrown stones.');
    return false;
  }
  player.x = nx;
  player.y = ny;
  slideOnIce(state, region, player, dx, dy, true);
  return true;
}

function throwStone(state, dx, dy) {
  const region = currentRegion(state);
  const player = state.player;
  if (player.stones <= 0) {
    addLog(state, 'No stones left. Piles : in the pass refill your pouch.');
    return false;
  }
  player.stones -= 1;
  state.stats.stonesThrown += 1;
  let x = player.x;
  let y = player.y;
  for (let i = 0; i < 6; i += 1) {
    x += dx; y += dy;
    const tile = tileAt(region, x, y);
    if (tile === '#' || tile === '^' || tile === 'T' || tile === 'X') {
      addLog(state, 'Your stone cracks against rock. Cover works both ways.');
      return true;
    }
    const enemy = enemyAt(region, x, y);
    if (enemy) {
      addLog(state, `Your stone hits the ${ENEMIES[enemy.type].name} for 2.`);
      damageEnemy(state, enemy, 2, 'falls to a thrown stone');
      return true;
    }
  }
  addLog(state, 'Your stone skips away into the pass.');
  return true;
}

function useOil(state, dx, dy) {
  const region = currentRegion(state);
  const player = state.player;
  if (!hasGear(player, 'oil')) {
    addLog(state, 'No Oil Flask % in your pack.');
    return false;
  }
  const tx = player.x + dx;
  const ty = player.y + dy;
  const enemy = enemyAt(region, tx, ty);
  const tile = tileAt(region, tx, ty);
  const denHere = region.items.some((it) => it.kind === 'den' && Math.abs(it.x - tx) <= 1 && Math.abs(it.y - ty) <= 1);
  if ((enemy && enemy.type === 'beast') || denHere) {
    player.gear = player.gear.filter((g) => g !== 'oil');
    const beast = region.enemies.find((e) => e.type === 'beast' && e.alive);
    if (beast) beast.alive = false;
    state.beastDriven = true;
    addLog(state, 'Oil on the den, flame on the wind: the beast crashes away over the ridge, driven out.');
    checkQuestDone(state);
    return true;
  }
  if (tile === '"') {
    player.gear = player.gear.filter((g) => g !== 'oil');
    let burned = 0;
    for (let yy = ty - 1; yy <= ty + 1; yy += 1) {
      for (let xx = tx - 1; xx <= tx + 1; xx += 1) {
        if (tileAt(region, xx, yy) === '"') { setTile(region, xx, yy, '.'); burned += 1; }
      }
    }
    addLog(state, `The oil catches: ${burned} bramble tiles burn away.`);
    return true;
  }
  if (enemy) {
    player.gear = player.gear.filter((g) => g !== 'oil');
    addLog(state, `Burning oil drives the ${ENEMIES[enemy.type].name} back (3 damage, fleeing).`);
    damageEnemy(state, enemy, 3, 'burns and falls');
    if (enemy.alive) enemy.fleeing = 3;
    return true;
  }
  addLog(state, 'Oil needs a target: bramble ", the beast, or its den — in the direction you aim.');
  return false;
}

function executeCharge(state, region, enemy, intent) {
  const def = ENEMIES[enemy.type];
  const { dx, dy } = intent;
  const maxSteps = tileAt(region, enemy.x, enemy.y) === '=' ? 9 : 7;
  for (let i = 0; i < maxSteps; i += 1) {
    const nx = enemy.x + dx;
    const ny = enemy.y + dy;
    if (nx === state.player.x && ny === state.player.y) {
      const dealt = damagePlayer(state, def.dmg, `a ${def.name.toLowerCase()} charge`);
      addLog(state, `The ${def.name} charges into you for ${dealt} and knocks you back.`);
      const kx = state.player.x + dx;
      const ky = state.player.y + dy;
      if (passable(region, kx, ky, state.player.gear) && !occupied(region, state, kx, ky)) {
        state.player.x = kx;
        state.player.y = ky;
        slideOnIce(state, region, state.player, dx, dy, true);
      }
      return;
    }
    const other = enemyAt(region, nx, ny);
    if (other) {
      addLog(state, `The ${def.name} charges into the ${ENEMIES[other.type].name} (2 damage).`);
      damageEnemy(state, other, 2, 'falls to a friendly charge');
      return;
    }
    const tile = tileAt(region, nx, ny);
    if (tile === ' ') {
      enemy.alive = false;
      state.stats.kills += 1;
      addLog(state, `The ${def.name} charges straight into the pit. You stepped aside; the mountain did the rest.`);
      return;
    }
    if (!passable(region, nx, ny, ['rope'])) {
      addLog(state, `The ${def.name} crashes into rock: 2 damage, stunned for 2 turns. Strike it now.`);
      damageEnemy(state, enemy, 2, 'falls after its crash');
      if (enemy.alive) enemy.stunned = 2;
      return;
    }
    enemy.x = nx;
    enemy.y = ny;
    if (tile === '"') damageEnemy(state, enemy, 1, 'bleeds out in the bramble');
    if (!enemy.alive) return;
  }
}

function enemyPhase(state) {
  const region = currentRegion(state);
  const player = state.player;
  for (const enemy of region.enemies) {
    if (!enemy.alive || state.screen === 'outcome') continue;
    if (enemy.stunned > 0) { enemy.stunned -= 1; continue; }
    if (enemy.cooldown > 0) enemy.cooldown -= 1;
    const intent = enemy.intent || { kind: 'move' };
    const def = ENEMIES[enemy.type];

    if (enemy.fleeing > 0) {
      enemy.fleeing -= 1;
      if (enemy.type === 'crow' && enemy.carrying) {
        const step = stepToward(state, region, enemy, { x: enemy.x < MAP_W / 2 ? 1 : MAP_W - 2, y: enemy.y }, false);
        if (step) { enemy.x = step.x; enemy.y = step.y; }
        if (enemy.x <= 1 || enemy.x >= MAP_W - 2) {
          enemy.alive = false;
          addLog(state, 'The crow escapes with your goods. Gone.');
        }
      } else {
        const step = stepToward(state, region, enemy, player, true);
        if (step) { enemy.x = step.x; enemy.y = step.y; slideOnIce(state, region, enemy, Math.sign(step.x - enemy.x), Math.sign(step.y - enemy.y), false); }
      }
      continue;
    }

    switch (intent.kind) {
      case 'bite': {
        if (adjacent(enemy, player)) {
          let dmg = def.dmg;
          if (enemy.type === 'wolf') {
            const flanked = region.enemies.some((e) => e !== enemy && e.alive && e.type === 'wolf' && adjacent(e, player));
            if (flanked) dmg += 1;
          }
          if (enemy.type === 'shade') {
            if (hasGear(player, 'salt')) {
              addLog(state, 'The shade drains at you, but the Salt Charm turns it: no HP lost, 1 stamina gone.');
              player.stamina = Math.max(0, player.stamina - 1);
            } else {
              const dealt = damagePlayer(state, dmg, 'a shade drain');
              player.stamina = Math.max(0, player.stamina - 1);
              addLog(state, `The shade drains ${dealt} HP and 1 stamina.`);
            }
          } else {
            const dealt = damagePlayer(state, dmg, `a ${def.name.toLowerCase()} attack`);
            addLog(state, `The ${def.name} hits you for ${dealt}${player.braced ? ' (braced: halved)' : ''}.`);
          }
        } else {
          const step = stepToward(state, region, enemy, player);
          if (step) { enemy.x = step.x; enemy.y = step.y; }
        }
        break;
      }
      case 'charge':
        executeCharge(state, region, enemy, intent);
        break;
      case 'throw': {
        const dist = manhattan(enemy, player);
        if (hasLineOfSight(region, enemy.x, enemy.y, player.x, player.y) && dist <= 7) {
          const dealt = damagePlayer(state, def.dmg, 'a slinger stone');
          addLog(state, `A slinger stone hits you for ${dealt}. Cover ^ breaks its sight.`);
        } else {
          addLog(state, 'A slinger stone cracks on the rock where you stood. Cover works.');
        }
        enemy.cooldown = 3;
        break;
      }
      case 'slam': {
        addLog(state, 'The Yeti slams the ground: everything in the square takes 3.');
        const tiles = intent.tiles || [];
        if (tiles.some((t) => t.x === player.x && t.y === player.y)) {
          damagePlayer(state, 3, 'a yeti slam');
        }
        for (const other of region.enemies) {
          if (other !== enemy && other.alive && tiles.some((t) => t.x === other.x && t.y === other.y)) {
            damageEnemy(state, other, 3, 'falls to the yeti slam');
          }
        }
        break;
      }
      case 'steal': {
        if (adjacent(enemy, player)) {
          if (player.potions > 0) {
            player.potions -= 1;
            enemy.carrying = 'potion';
            addLog(state, 'The crow snatches a potion and bolts for the edge!');
          } else if (player.stones > 0) {
            player.stones = Math.max(0, player.stones - 2);
            enemy.carrying = 'stones';
            addLog(state, 'The crow snatches your stones and bolts!');
          }
          enemy.fleeing = 99;
        }
        break;
      }
      case 'flee': {
        const step = stepToward(state, region, enemy, player, true);
        if (step) { enemy.x = step.x; enemy.y = step.y; }
        break;
      }
      case 'idle': {
        // Unaware hunters prowl: an occasional step, no hunting yet.
        if (combatRng(state).chance(0.3)) {
          const step = stepToward(state, region, enemy, { x: enemy.x + combatRng(state).int(-4, 4), y: enemy.y + combatRng(state).int(-4, 4) }, false);
          if (step) { enemy.x = step.x; enemy.y = step.y; }
        }
        break;
      }
      default: {
        // Ordinary movement, with terrain and creature pace respected.
        const onScree = tileAt(region, enemy.x, enemy.y) === ',';
        if (onScree && state.turn % 2 === 1) break;
        if (enemy.type === 'yeti' && state.turn % 2 === 1) break;
        if (enemy.type === 'slinger') {
          const dist = manhattan(enemy, player);
          if (dist < 3) {
            const step = stepToward(state, region, enemy, player, true);
            if (step) { enemy.x = step.x; enemy.y = step.y; }
          } else if (!(dist <= 7 && hasLineOfSight(region, enemy.x, enemy.y, player.x, player.y))) {
            const step = stepToward(state, region, enemy, player);
            if (step) { enemy.x = step.x; enemy.y = step.y; }
          }
          break;
        }
        const steps = enemy.type === 'shade' && region.dark && !hasGear(player, 'torch') ? 2 : 1;
        for (let s = 0; s < steps; s += 1) {
          const step = stepToward(state, region, enemy, player);
          if (!step) break;
          const dx = Math.sign(step.x - enemy.x);
          const dy = Math.sign(step.y - enemy.y);
          enemy.x = step.x;
          enemy.y = step.y;
          slideOnIce(state, region, enemy, dx, dy, false);
          if (adjacent(enemy, player)) break;
        }
        break;
      }
    }
  }
}

function hazards(state) {
  const region = currentRegion(state);
  const player = state.player;
  const coldHere = region.cold || (state.phase === 'return' && state.regionIndex >= 4);
  if (coldHere) {
    state.coldCounter += 1;
    const threshold = region.coldFaster ? 4 : 8;
    if (state.coldCounter >= threshold) {
      state.coldCounter = 0;
      if (hasGear(player, 'cloak')) {
        addLog(state, 'The cold claws at your Warm Cloak and fails.');
      } else {
        damagePlayer(state, 1, 'the killing cold');
        addLog(state, 'Cold bites: 1 HP. A Warm Cloak ( stops this.');
      }
    }
  }
  if (region.wind) {
    state.windCounter += 1;
    const every = region.windEvery || 4;
    if (state.windCounter === every - 1) addLog(state, 'Wind rises on the ridge: next turn it shoves everything west.');
    if (state.windCounter >= every) {
      state.windCounter = 0;
      addLog(state, 'A gust shoves everything one tile west!');
      const gust = (entity, isPlayer) => {
        const nx = entity.x - 1;
        const ny = entity.y;
        if (tileAt(region, nx, ny) === ' ' && !isPlayer) {
          entity.alive = false;
          state.stats.kills += 1;
          addLog(state, `The wind takes the ${ENEMIES[entity.type].name} into the chasm.`);
          return;
        }
        if (passable(region, nx, ny, isPlayer ? player.gear : ['rope']) && !occupied(region, state, nx, ny)) {
          entity.x = nx;
          entity.y = ny;
        }
      };
      for (const enemy of region.enemies) if (enemy.alive) gust(enemy, false);
      gust(player, true);
    }
  }
}

/**
 * Play one player action and, when it spends a turn, the enemy turn after it.
 * Returns true when a turn was spent. Failed bumps (walls, a bridge without
 * Rope) cost nothing but teach the gate.
 */
export function playerAction(state, action) {
  if (state.screen === 'outcome') return false;
  if (state.prompt && state.prompt.kind === 'swap') {
    if (action.kind === 'swap') resolveSwap(state, action.index);
    return false;
  }
  state.player.braced = false;
  let spent = false;
  let changedRegion = false;

  switch (action.kind) {
    case 'move': {
      spent = movePlayer(state, action.dx, action.dy, action.push);
      if (spent && state.screen !== 'outcome') {
        tryPickup(state);
        if (state.prompt) return true; // swap choice pauses the world
        const region = currentRegion(state);
        const tile = tileAt(region, state.player.x, state.player.y);
        if (tile === '>' && state.regionIndex < 8) {
          enterRegion(state, state.regionIndex + 1, true);
          changedRegion = true;
        } else if (tile === '<' && state.regionIndex > 0) {
          enterRegion(state, state.regionIndex - 1, false);
          changedRegion = true;
        } else {
          checkGate(state);
        }
      }
      break;
    }
    case 'brace':
      state.player.braced = true;
      state.player.stamina = Math.min(state.player.maxStamina, state.player.stamina + 1);
      addLog(state, 'You brace: next damage halved, +1 stamina. Wolves hesitate at a steady stance.');
      spent = true;
      break;
    case 'throw':
      spent = throwStone(state, action.dx, action.dy);
      break;
    case 'potion':
      if (state.player.potions <= 0) { addLog(state, 'No potions left.'); break; }
      if (state.player.hp >= state.player.maxHp) { addLog(state, 'Already at full health.'); break; }
      state.player.potions -= 1;
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 8);
      addLog(state, `You drink a potion: +8 HP (now ${state.player.hp}). It takes your turn — choose the moment.`);
      spent = true;
      break;
    case 'oil':
      spent = useOil(state, action.dx, action.dy);
      break;
    case 'torch':
      if (!hasGear(state.player, 'torch')) { addLog(state, 'No Torch i to raise.'); break; }
      state.torchRaised = true;
      addLog(state, 'You raise the Torch high: wolves shy, shades flee the light this turn.');
      spent = true;
      break;
    case 'interact': {
      const region = currentRegion(state);
      const tile = tileAt(region, state.player.x, state.player.y);
      if (tile === '?') {
        addLog(state, state.quest.clue);
        spent = true;
      } else {
        spent = tryPickup(state);
      }
      break;
    }
    default:
      break;
  }

  if (!spent || state.screen === 'outcome') return spent;
  state.turn += 1;
  if (!changedRegion) {
    enemyPhase(state);
    if (state.screen !== 'outcome') hazards(state);
  }
  state.torchRaised = false;
  if (state.screen !== 'outcome') refreshIntents(state, currentRegion(state));
  return true;
}

export { MAP_H };
