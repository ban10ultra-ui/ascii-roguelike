// state.js — the run itself: one adventurer, one seed, nine regions, and the
// turn-by-turn record of what happened. This module owns starting a run,
// moving between regions, picking gear up (with the pack-full swap choice),
// finishing the quest, turning the pass stormy for the way back, and ending
// the run in victory or death.

import { generateRegion, applyReturnDelta, tileAt, setTile } from './regions.js';
import { questForSeed, QUESTS, RETURN_CHANGES } from './quest.js';
import { GEAR, PACK_SIZE, MAX_POTIONS, MAX_STONES, hasGear } from './gear.js';
import { spawnStats, refreshIntents } from './enemies.js';

export const MAX_HP = 24;

/** Start a fresh run from a seed. The same seed always starts the same run. */
export function newGame(seed) {
  const cleanSeed = Math.abs(Math.trunc(Number(seed) || 1));
  const questType = questForSeed(cleanSeed);
  const state = {
    seed: cleanSeed,
    quest: QUESTS[questType],
    screen: 'play',
    phase: 'out',
    regionIndex: 0,
    regions: new Map(),
    player: {
      x: 3, y: 10, hp: MAX_HP, maxHp: MAX_HP,
      gear: [], potions: 1, stones: 3, stamina: 2, maxStamina: 3,
      braced: false,
    },
    turn: 0,
    log: [],
    prompt: null,
    torchRaised: false,
    coldCounter: 0,
    windCounter: 0,
    relicCarried: false,
    wardStonesBroken: 0,
    beastDriven: false,
    visited: new Set([0]),
    stats: { kills: 0, damageTaken: 0, pushes: 0, stonesThrown: 0, gearSwaps: 0 },
    outcome: null,
    returnAnnounced: false,
  };
  const region = ensureRegion(state, 0);
  state.player.x = 3;
  state.player.y = region.entry.y;
  addLog(state, `Seed ${cleanSeed}. ${state.quest.title}. Nine regions lie between you and the summit.`);
  addLog(state, state.quest.clue);
  addLog(state, 'Walk east with Arrow keys or WASD. Bump an enemy to strike it. Death ends the run.');
  refreshIntents(state, region);
  return state;
}

/** The region the player is standing in. */
export function currentRegion(state) {
  return state.regions.get(state.regionIndex);
}

/** Generate a region on first entry (storm-changed if the return has begun). */
export function ensureRegion(state, index) {
  if (!state.regions.has(index)) {
    const region = generateRegion(state.seed, index, state.quest.type, state.phase === 'return');
    region.changes = RETURN_CHANGES[index + 1] || [];
    for (const enemy of region.enemies) if (enemy.hp === 0) spawnStats(enemy);
    state.regions.set(index, region);
  }
  return state.regions.get(index);
}

/** Move the player into a neighbouring region, arriving at its near edge. */
export function enterRegion(state, index, fromWest) {
  state.regionIndex = index;
  state.visited.add(index);
  const region = ensureRegion(state, index);
  if (fromWest) {
    state.player.x = 3;
    state.player.y = region.entry.y;
  } else {
    state.player.x = region.exit ? region.exit.x - 1 : 42;
    state.player.y = region.entry.y;
  }
  state.player.braced = false;
  state.torchRaised = false;
  addLog(state, `Region ${index + 1} of 9 — ${region.name}.`);
  if (region.hint) addLog(state, region.hint);
  if (state.phase === 'return' && region.changed) {
    for (const change of region.changes) addLog(state, `Changed: ${change}`);
  }
  refreshIntents(state, region);
  return region;
}

/** Append a line to the run log (the panel shows the last four). */
export function addLog(state, text) {
  state.log.push(text);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

/**
 * Pick up whatever the player is standing on. Gear with a full pack opens
 * the swap choice instead: drop a carried piece, or leave the new one.
 */
export function tryPickup(state) {
  const region = currentRegion(state);
  const { player } = state;
  const item = region.items.find((it) => it.x === player.x && it.y === player.y);
  if (!item) return false;
  if (item.kind === 'potion') {
    if (player.potions >= MAX_POTIONS) { addLog(state, 'Your potion pouch is full (3).'); return true; }
    player.potions += 1;
    region.items = region.items.filter((it) => it !== item);
    addLog(state, `Picked up a potion ! (${player.potions}/3). Press 1 to drink (+8 HP).`);
    return true;
  }
  if (item.kind === 'stones') {
    const gained = Math.min(3, MAX_STONES - player.stones);
    if (gained <= 0) { addLog(state, 'Your stone pouch is full (6).'); return true; }
    player.stones += gained;
    region.items = region.items.filter((it) => it !== item);
    addLog(state, `Picked up ${gained} throwing stones : (${player.stones}/6). Press T, then a direction.`);
    return true;
  }
  if (item.kind === 'gear') {
    const gear = GEAR[item.id];
    if (hasGear(player, item.id)) return true;
    if (player.gear.length < PACK_SIZE) {
      player.gear.push(item.id);
      region.items = region.items.filter((it) => it !== item);
      addLog(state, `Took the ${gear.name} ${gear.glyph}. ${gear.desc}`);
      return true;
    }
    state.prompt = { kind: 'swap', item };
    addLog(state, `Pack full (3/3). Take the ${gear.name}? Choose what to leave behind.`);
    return true;
  }
  if (item.kind === 'relic') {
    region.items = region.items.filter((it) => it !== item);
    state.relicCarried = true;
    addLog(state, 'You lift the Sun Relic * from the shrine. It is warm as a held coal.');
    checkQuestDone(state);
    return true;
  }
  if (item.kind === 'ward') {
    if (hasGear(player, 'salt')) {
      region.items = region.items.filter((it) => it !== item);
      state.wardStonesBroken += 1;
      addLog(state, `The Salt Charm hisses: ward-stone ${state.wardStonesBroken} of 3 breaks.`);
      checkQuestDone(state);
    } else {
      addLog(state, 'The ward-stone * drains you for 3 HP. The clue was true: Salt breaks them. (Find the Salt Charm o.)');
      damagePlayer(state, 3, 'a ward-stone curse');
    }
    return true;
  }
  if (item.kind === 'den') {
    addLog(state, 'The beast den: bones, scorched earth, a smell of musk. Oil [2] here would drive it out.');
    return true;
  }
  return false;
}

/** Resolve the pack-full swap choice: index of the gear to leave, or -1. */
export function resolveSwap(state, leaveIndex) {
  if (!state.prompt || state.prompt.kind !== 'swap') return;
  const region = currentRegion(state);
  const item = state.prompt.item;
  state.prompt = null;
  if (leaveIndex < 0 || leaveIndex >= state.player.gear.length) {
    addLog(state, `You leave the ${GEAR[item.id].name} where it lies.`);
    return;
  }
  const leftId = state.player.gear[leaveIndex];
  state.player.gear[leaveIndex] = item.id;
  item.id = leftId;
  state.stats.gearSwaps += 1;
  addLog(state, `Swapped: took the ${GEAR[state.player.gear[leaveIndex]].name}, left the ${GEAR[leftId].name} behind. The pass will remember that choice.`);
  void region;
}

/** Has the seed's one quest just been finished? Then the storm turns. */
export function checkQuestDone(state) {
  if (state.phase !== 'out') return;
  const done =
    (state.quest.type === 'relic' && state.relicCarried) ||
    (state.quest.type === 'curse' && state.wardStonesBroken >= 3) ||
    (state.quest.type === 'beast' && state.beastDriven);
  if (!done) return;
  state.phase = 'return';
  state.returnAnnounced = true;
  for (const region of state.regions.values()) {
    applyReturnDelta(region, state.seed);
    for (const enemy of region.enemies) if (enemy.hp === 0) spawnStats(enemy);
  }
  addLog(state, state.quest.doneText);
  addLog(state, 'THE PASS HAS CHANGED: storm, rockfall, risen water, new hunters. Return west to the Gate + in Region 1.');
}

/** Damage the player, honouring brace; death ends the run with its outcome. */
export function damagePlayer(state, amount, cause) {
  const player = state.player;
  let dealt = amount;
  if (player.braced && amount > 0) dealt = Math.max(1, Math.floor(amount / 2));
  player.hp -= dealt;
  state.stats.damageTaken += dealt;
  if (player.hp <= 0) {
    player.hp = 0;
    endRun(state, 'dead', cause);
  }
  return dealt;
}

/** Finish the run and build the outcome report the end screen shows. */
export function endRun(state, result, cause = '') {
  if (state.screen === 'outcome') return;
  state.screen = 'outcome';
  state.outcome = {
    result,
    cause,
    seed: state.seed,
    questTitle: state.quest.title,
    questDone: state.phase === 'return' || result === 'won',
    region: state.regionIndex + 1,
    regionName: currentRegion(state).name,
    turns: state.turn,
    kills: state.stats.kills,
    regionsVisited: state.visited.size,
    gear: state.player.gear.map((id) => GEAR[id].name),
    hpLeft: state.player.hp,
    headline: result === 'won'
      ? 'RUN COMPLETE — THE MOUNTAIN LET YOU HOME'
      : 'RUN ENDED — THE MOUNTAIN KEEPS YOU',
    summary: result === 'won'
      ? state.quest.winText
      : `Death ends the run: ${cause} in Region ${state.regionIndex + 1} (${currentRegion(state).name}).`,
  };
}

/** Stepping on the Gate + with the quest done wins; before that it warns. */
export function checkGate(state) {
  const region = currentRegion(state);
  if (tileAt(region, state.player.x, state.player.y) !== '+') return false;
  if (state.phase === 'return') {
    endRun(state, 'won');
    return true;
  }
  addLog(state, 'The Gate +. Beyond it, home. But the quest is not done: the mountain still calls.');
  return true;
}

/** Break cracked rock with the Pickaxe (bump), if carried. */
export function tryBreakRock(state, x, y) {
  const region = currentRegion(state);
  if (tileAt(region, x, y) !== 'X') return false;
  if (!hasGear(state.player, 'pickaxe')) {
    addLog(state, 'Cracked rock X. A Pickaxe / would break it. The long way round may serve.');
    return true;
  }
  setTile(region, x, y, '.');
  addLog(state, 'The Pickaxe rings: cracked rock X breaks open.');
  return true;
}
