// quest.js — each seed sets exactly one quest, and one true clue.
// The clue is carved at the Trailhead Gate and repeated in the side panel all
// run long. It never lies: it names the objective, the gear the pass will
// demand, and the danger that gear answers.

export const QUEST_TYPES = ['relic', 'curse', 'beast'];

/** The one quest a seed sets: seed mod 3, so seeds cycle the three quests. */
export function questForSeed(seed) {
  const n = Math.abs(Math.trunc(Number(seed) || 0));
  return QUEST_TYPES[n % 3];
}

export const QUESTS = {
  relic: {
    type: 'relic',
    title: 'RECOVER THE SUN RELIC',
    objective: 'Take the Sun Relic * from the Summit Shrine (Region 9), then return to the Gate +.',
    clue: 'True clue: "The Sun Relic sleeps in the Summit Shrine (Region 9), behind cracked rock. A Pickaxe opens it; a Cloak keeps the cold off on the way back."',
    goalRegion: 9,
    needsGear: ['pickaxe', 'cloak'],
    doneText: 'The Sun Relic is yours. Now the pass must be crossed again — and it has changed.',
    winText: 'Relic recovered and carried home through the storm.',
  },
  curse: {
    type: 'curse',
    title: 'BREAK THE CURSE',
    objective: 'Break the 3 ward-stones * in Regions 5, 7 and 9, then return to the Gate +.',
    clue: 'True clue: "Three ward-stones hold the curse: where water sings (Region 5), where ice falls (Region 7), and at the Summit (Region 9). Salt breaks them; bare hands bleed."',
    goalRegion: 9,
    needsGear: ['salt', 'cloak'],
    doneText: 'The third ward-stone cracks. The curse lifts — and the storm answers.',
    winText: 'Curse broken, stone by stone, and the pass crossed home.',
  },
  beast: {
    type: 'beast',
    title: 'DRIVE OUT THE BEAST',
    objective: 'Drive the great beast B from its den in Region 9, then return to the Gate +.',
    clue: 'True clue: "The beast dens at the Summit (Region 9) and fears fire-smell above all: Oil on its den drives it out. Fight it only with an Axe, a Cloak, and a way back."',
    goalRegion: 9,
    needsGear: ['oil', 'cloak'],
    doneText: 'The beast crashes away over the ridge. The pass is yours again — changed, and storm-lit.',
    winText: 'Beast driven out, and the long way home walked.',
  },
};

/** Short quest progress line for the side panel. */
export function questProgress(state) {
  const q = state.quest;
  if (state.phase === 'return') return 'Quest done — RETURN to the Gate + in Region 1.';
  if (q.type === 'relic') return state.relicCarried ? 'Relic carried — return to the Gate +.' : 'Relic still in the Summit Shrine (Region 9).';
  if (q.type === 'curse') return `Ward-stones broken: ${state.wardStonesBroken} of 3 (Regions 5, 7, 9).`;
  return state.beastDriven ? 'Beast driven out — return to the Gate +.' : 'Beast still dens at the Summit (Region 9).';
}

/**
 * What changes in each region once the quest is done and the traveller turns
 * back. The return journey is a different pass: rockfalls, risen water,
 * spreading ice and storm wolves, each named on screen when you meet it.
 */
export const RETURN_CHANGES = {
  1: ['Storm light over the Gate: home is close, and watched.'],
  2: ['Storm wolves hunt the Pine Slope now (+2 wolves).', 'A fallen pine blocks the old cache pocket.'],
  3: ['Ice has crept over the scree: the shelf slides.', 'A ram holds the narrow shelf.'],
  4: ['Rockfall! The rope bridge is blocked by fallen rock X.', 'The ledge is sheet ice — Crampons or a careful slide.'],
  5: ['The meltwater has risen: two stepping stones are gone.', 'A second slinger watches the falls.'],
  6: ['The Hollow is darker: torchlight reaches less far.', 'Another shade has woken.'],
  7: ['Blizzard: cold bites twice as fast, ice spreads.'],
  8: ['Wind gusts every 3 turns now, and bramble spreads.'],
  9: ['The shrine stands empty behind you. The storm owns it now.'],
};
