// gear.js — the gear found in the pass, and how it gates danger.
// The pack holds only three pieces of gear, so what you carry is a decision:
// every gate in the pass names the gear that opens it, and the long way round
// is always there for the traveller who left that gear behind.

/** How many pieces of gear the pack holds. Potions and stones ride on top. */
export const PACK_SIZE = 3;
export const MAX_POTIONS = 3;
export const MAX_STONES = 6;

export const GEAR = {
  rope: {
    id: 'rope',
    name: 'Rope',
    glyph: '&',
    colour: '#e8c15a',
    desc: 'Cross the rope bridge over the Chasm safely.',
    gate: 'The Chasm bridge (Region 4) needs Rope.',
  },
  torch: {
    id: 'torch',
    name: 'Torch',
    glyph: 'i',
    colour: '#ff9d45',
    desc: 'Light the Dark Hollow; wolves and shades fear it.',
    gate: 'The Dark Hollow (Region 6) is blind without a Torch.',
  },
  crampons: {
    id: 'crampons',
    name: 'Crampons',
    glyph: 'v',
    colour: '#bfe3ff',
    desc: 'Walk on ice without sliding.',
    gate: 'Icefall ice (Region 7) slides you without Crampons.',
  },
  cloak: {
    id: 'cloak',
    name: 'Warm Cloak',
    glyph: '(',
    colour: '#d98cb3',
    desc: 'No cold damage in the high regions.',
    gate: 'Regions 7-9 bite 1 HP every 8 turns without a Cloak.',
  },
  pickaxe: {
    id: 'pickaxe',
    name: 'Pickaxe',
    glyph: '/',
    colour: '#cfd6dd',
    desc: 'Break cracked rock X and clear rockfalls.',
    gate: 'Cracked rock X blocks vaults and shortcuts.',
  },
  salt: {
    id: 'salt',
    name: 'Salt Charm',
    glyph: 'o',
    colour: '#f2f2e4',
    desc: 'Break curse ward-stones; shades drain half.',
    gate: 'Ward-stones drain 3 HP without a Salt Charm.',
  },
  axe: {
    id: 'axe',
    name: 'Ice Axe',
    glyph: 'A',
    colour: '#9fd8ff',
    desc: '+2 strike damage; cut through bramble.',
    gate: 'Bramble " wounds you unless cut with the Axe.',
  },
  oil: {
    id: 'oil',
    name: 'Oil Flask',
    glyph: '%',
    colour: '#ffd76a',
    desc: 'Burn bramble, or drive the beast from its den.',
    gate: 'The beast fears fire-smell: Oil drives it out.',
  },
};

/**
 * Where each piece of gear waits, by region number (1-based). Placement is
 * quest-aware: gear a quest needs is always found before the gate it opens,
 * so every seed is completable, but the pack limit still forces a choice.
 */
export function gearPlan(questType) {
  const plan = {
    2: ['rope', 'axe'],
    3: ['pickaxe'],
    4: ['crampons'],
    5: ['torch', 'cloak'],
    6: ['salt'],
    7: ['oil'],
    8: [],
  };
  if (questType === 'curse') {
    // The first ward-stone stands in Region 5, so the Salt Charm comes earlier.
    plan[4] = ['crampons', 'salt'];
    plan[6] = ['oil'];
    plan[7] = [];
  }
  if (questType === 'beast') {
    // Oil is the kind way to settle the beast; leave it on Wind Ridge.
    plan[7] = [];
    plan[8] = ['oil'];
  }
  return plan;
}

/** True when the player carries the named gear. */
export function hasGear(player, id) {
  return player.gear.includes(id);
}
