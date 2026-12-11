# When the Mountain Calls — The ASCII Roguelike

![make.fun bounty](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)
![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/ban10ultra-ui/ascii-roguelike/rank.svg)
![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/ban10ultra-ui/ascii-roguelike/reward.svg)

An original desktop browser roguelike drawn in coloured ASCII. One adventurer, shown as `@`, crosses a seeded mountain pass of **nine connected regions** on keyboard turns. Each seed sets exactly one quest — **recover the Sun Relic, break the curse, or drive out the beast** — and carves one **true clue** at the Trailhead Gate. Gear found in the pass gates the danger, and the pack holds only three pieces, so what you carry is a decision. Finish the quest at the Summit Shrine, then cross the pass again — rockfall, risen water, spreading ice and storm hunters have changed it. Death ends the run, and the run reports its outcome.

Built for the make.fun bounty "When the Mountain Calls: The ASCII Roguelike" by **@ban-10** (ban10ultra-ui).

## The tactical heart

Every hunter telegraphs its next intent, and red tiles show where pain lands next turn. Ordinary encounters are choices, not dice:

- **Ram** charges in a straight line — step off the red line and it crashes into rock, stunned.
- **Wolf** packs flank for bonus damage — break the flank, brace, push one toward a pit, or raise the Torch.
- **Slinger** throws only in clear sight — boulders `^` and pines `T` are cover.
- **Shade** is fast in darkness — torchlight drives it back, a Salt Charm halves its drain.
- **Yeti** slams the 3×3 around itself — leave the square, or let the slam hit its own side.
- **Crow** steals your potions and stones — throw a stone to stop it, or let it go.

Your verbs: move (bump to strike), **push** (Shift+move: into pits, ice, water or rock), **brace** (halve damage, regain stamina), **throw stones**, drink potions, burn oil, raise the torch. Terrain fights too: ice slides, meltwater refuses wolves, scree slows hunters, wind shoves everything west.

## Gear gates danger

| Gear | Gate it opens |
|---|---|
| Rope `&` | The Chasm rope bridge (Region 4) |
| Torch `i` | The Dark Hollow (Region 6) is blind without it |
| Crampons `v` | Icefall ice (Region 7) slides you without them |
| Warm Cloak `(` | Regions 7–9 bite 1 HP every 8 turns without it |
| Pickaxe `/` | Cracked rock `X` vaults and rockfalls |
| Salt Charm `o` | Curse ward-stones drain 3 HP without it |
| Ice Axe `A` | +2 strike damage; cuts bramble |
| Oil Flask `%` | Burns bramble; drives the beast from its den |

Every gate has a long way round — the ledge instead of the bridge, the bramble gap instead of the vault door — so a seed is always completable, but the pack limit (3) makes every swap a real trade.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and visit http://localhost:8080). It plays fully offline; no network request is made.

- **Move:** Arrow keys / WASD / HJKL, diagonals Q E Z C (or click a neighbouring tile)
- **Strike:** bump into a hunter · **Push:** Shift+move · **Brace:** Space
- **Throw stone:** T, then a direction · **Potion:** 1 · **Oil:** 2, then a direction · **Raise Torch:** 3
- **Pick up / read:** G · **Help:** ? · **Restart:** R
- **Seed:** `?seed=N` in the URL. The same seed always deals the same pass, quest and clue (seed mod 3 cycles relic / curse / beast).

Travel east through Regions 1–9 (`>` onward, `<` back), finish the quest at the Summit, then return west to the Gate `+` in Region 1. Permadeath: death ends the run.

## Screenshots

1. `1-cover.jpg` — Region 3 encounter: flanked by wolves, a ram lining up its charge, and the tactical choice spelled out.
2. `2-gear.jpg` — Region 4, the Chasm: pack full, Rope on the ground, the bridge ahead. Gear is a decision.
3. `3-return.jpg` — The return journey: rockfall blocks the bridge, the ledge is sheet ice, storm hunters wait.
4. `4-end.jpg` — The run's outcome report: relic recovered, changed pass crossed, 12 HP to spare.

## Source layout

Hand-written ES modules, no libraries, one clear job per file:

- `game/src/rng.js` — deterministic seeded randomness (mulberry32)
- `game/src/gear.js` — gear definitions, gates, quest-aware placement
- `game/src/quest.js` — the three quests, true clues, return-journey changes
- `game/src/regions.js` — nine region generators, terrain, pathfinding, connectivity repair
- `game/src/enemies.js` — hunter types, awareness, telegraphed intents
- `game/src/state.js` — the run: regions, pickups and swaps, quest completion, outcomes
- `game/src/combat.js` — turns: strikes, pushes, braces, throws, enemy execution, hazards
- `game/src/render.js` — ASCII map, panels, choice box, title and outcome screens
- `game/src/input.js` — keyboard, mouse and buttons
- `game/src/shots.js` — the four screenshot scenes, staged with the game's own rules
- `game/src/main.js` — boot and wiring

`main.ts` (Node 22, standard library only) hands the entry in: it copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library in `vendor/`.

## Testing

- Connectivity verified for seeds 1–60: every region is traversable entry→exit and exit→back, with all gear and with none, on both the outward and storm-changed return pass; every item is reachable.
- A tactical bot (distance-field movement with ice-slide simulation, strikes, pushes, braces, thrown stones, potions) won **6 of 19** full runs across all three quests; the rest died to telegraphed dangers — slinger stones, ram charges, a yeti slam — which is the game working as designed.

## Credits

Art: original ASCII glyphs and colours drawn in code by ban10ultra-ui (@ban-10) — no external art packs used. Engine: hand-written ES modules; no libraries (no rot.js needed). The hand-in library `vendor/makefun-game.ts` is make.fun's kit file, unchanged.

## License

MIT — see `LICENSE`.
