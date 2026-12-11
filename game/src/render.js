// render.js — drawing the pass in ASCII, and saying the important things
// big enough to read at a glance: the seed, the region, the quest, the true
// clue, the gear, what every hunter intends to do next, and the choice the
// traveller faces. The map is coloured ASCII; the panels are plain words.

import { tileAt, MAP_W, MAP_H } from './regions.js';
import { ENEMIES, dangerTiles, manhattan } from './enemies.js';
import { GEAR, PACK_SIZE, hasGear } from './gear.js';
import { questProgress } from './quest.js';
import { currentRegion } from './state.js';

const TILE_CLASS = {
  '#': 'rock', '.': 'floor', ',': 'scree', '=': 'ice', '~': 'water', ' ': 'chasm',
  '-': 'bridge', '^': 'boulder', X: 'cracked', '"': 'bramble', T: 'pine',
  '>': 'exit', '<': 'exit', '+': 'gate', '?': 'clue',
};

const TILE_LABEL = {
  '#': 'rock', '.': 'path', ',': 'scree (slows hunters)', '=': 'ice (slides)', '~': 'meltwater (wolves refuse)',
  ' ': 'chasm (push hunters in)', '-': 'rope bridge (needs Rope)', '^': 'boulder (cover)', X: 'cracked rock (Pickaxe)',
  '"': 'bramble (wounds; Axe cuts)', T: 'pine (cover)', '>': 'onward', '<': 'back', '+': 'the Gate home', '?': 'clue stone',
};

function esc(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function visionRadius(state, region) {
  if (!region.dark) return 99;
  const base = hasGear(state.player, 'torch') ? 9 : 3;
  return Math.max(2, base - (region.darkRadiusPenalty || 0));
}

function cellHtml(state, region, x, y, danger) {
  const player = state.player;
  const dist = Math.max(Math.abs(x - player.x), Math.abs(y - player.y));
  const radius = visionRadius(state, region);
  const dark = dist > radius;
  const tile = tileAt(region, x, y);
  let glyph = tile === ' ' ? ' ' : tile;
  let cls = TILE_CLASS[tile] || 'floor';
  let style = '';

  const item = region.items.find((it) => it.x === x && it.y === y);
  const enemy = region.enemies.find((e) => e.alive && e.x === x && e.y === y);

  if (dark) {
    if (tile === '#' || tile === '^' || tile === 'T') return '<span class="cell dimwall">#</span>';
    return '<span class="cell dark"> </span>';
  }
  if (item) {
    if (item.kind === 'gear') { glyph = GEAR[item.id].glyph; cls = 'gear'; style = `color:${GEAR[item.id].colour}`; }
    else if (item.kind === 'potion') { glyph = '!'; cls = 'potion'; }
    else if (item.kind === 'stones') { glyph = ':'; cls = 'stones'; }
    else if (item.kind === 'relic' || item.kind === 'ward') { glyph = '*'; cls = 'objective'; }
    else if (item.kind === 'den') { glyph = '*'; cls = 'den'; }
  }
  if (enemy) {
    glyph = ENEMIES[enemy.type].glyph;
    cls = 'enemy';
    style = `color:${ENEMIES[enemy.type].colour}`;
    if (enemy.stunned > 0) cls += ' stunned';
  }
  if (x === player.x && y === player.y) {
    glyph = '@';
    cls = 'player';
    style = '';
  }
  const dangerCls = danger.has(y * MAP_W + x) && !(x === player.x && y === player.y) ? ' danger' : '';
  return `<span class="cell ${cls}${dangerCls}"${style ? ` style="${style}"` : ''}>${esc(glyph)}</span>`;
}

function mapHtml(state) {
  const region = currentRegion(state);
  const danger = dangerTiles(region);
  const rows = [];
  for (let y = 0; y < MAP_H; y += 1) {
    let row = '';
    for (let x = 0; x < MAP_W; x += 1) row += cellHtml(state, region, x, y, danger);
    rows.push(`<div class="maprow">${row}</div>`);
  }
  return rows.join('');
}

function hpBar(player) {
  const filled = Math.round((player.hp / player.maxHp) * 12);
  return '█'.repeat(filled) + '░'.repeat(12 - filled);
}

function mountainHtml(state) {
  const marks = [];
  for (let i = 1; i <= 9; i += 1) {
    const here = state.regionIndex + 1 === i;
    const done = state.phase === 'return' && i >= state.regionIndex + 1;
    marks.push(`<span class="peak${here ? ' here' : ''}${done ? ' done' : ''}">${here ? '@' : ''}${i}</span>`);
  }
  return `<div class="mountain" aria-label="Pass progress, regions 1 to 9">
    <div class="regiontrack">${marks.join('<span class="link">—</span>')}</div>
    <div class="regionnames">1 Gate · 2 Pines · 3 Scree · 4 Chasm · 5 Falls · 6 Hollow · 7 Icefall · 8 Ridge · 9 Summit</div>
  </div>`;
}

function gearHtml(state) {
  const player = state.player;
  const slots = [];
  for (let i = 0; i < PACK_SIZE; i += 1) {
    const id = player.gear[i];
    if (id) {
      const g = GEAR[id];
      slots.push(`<div class="gearslot"><span class="glyph" style="color:${g.colour}">${esc(g.glyph)}</span> <b>${esc(g.name)}</b><span class="geargate">${esc(g.gate)}</span></div>`);
    } else {
      slots.push('<div class="gearslot empty">— empty slot —</div>');
    }
  }
  return slots.join('');
}

function intentsHtml(state) {
  const region = currentRegion(state);
  const near = region.enemies
    .filter((e) => e.alive)
    .sort((a, b) => manhattan(a, state.player) - manhattan(b, state.player))
    .slice(0, 4);
  if (near.length === 0) return '<div class="intent none">No hunter in this region. The pass is quiet — for now.</div>';
  return near.map((e) => {
    const def = ENEMIES[e.type];
    const intent = e.intent || { label: 'MOVES', detail: '' };
    return `<div class="intent"><span class="glyph" style="color:${def.colour}">${def.glyph}</span> <b>${esc(def.name)}</b> HP ${e.hp} — <b class="intentlabel">${esc(intent.label)}</b><span class="intentdetail">${esc(intent.detail)}</span></div>`;
  }).join('');
}

/** The ordinary-encounter choice, spelled out from the live intents. */
function choiceHtml(state) {
  const region = currentRegion(state);
  const player = state.player;
  const options = [];
  const intents = region.enemies.filter((e) => e.alive && e.intent).map((e) => e.intent);
  const kinds = new Set(intents.map((i) => i.kind));
  const adjacentEnemy = region.enemies.find((e) => e.alive && Math.max(Math.abs(e.x - player.x), Math.abs(e.y - player.y)) <= 1);
  if (kinds.has('charge')) options.push('<b>Step off the red line</b> → the charge crashes into rock: stunned, free strikes.');
  if (kinds.has('throw')) options.push('<b>Move behind ^ rock or T pine</b> → the stone cracks on cover; or close in and strike.');
  if (kinds.has('slam')) options.push('<b>Leave the marked 3×3</b> → the slam wastes itself, maybe on its own side.');
  if (adjacentEnemy) {
    options.push(`<b>Strike</b> the ${esc(ENEMIES[adjacentEnemy.type].name)} (bump it) — trade blows now.`);
    if (player.stamina > 0) options.push('<b>Push</b> it (Shift+move) — toward a pit, ice, water or rock changes the fight.');
  }
  if (kinds.has('bite')) options.push('<b>Brace [Space]</b> → halve the bite and regain stamina.');
  if (player.stones > 0) options.push(`<b>Throw a stone [T]</b> (${player.stones} left) → 2 damage from safety.`);
  if (hasGear(player, 'torch') && intents.length > 0) options.push('<b>Raise the Torch [3]</b> → wolves shy, shades flee.');
  if (player.potions > 0 && player.hp <= 10) options.push(`<b>Drink a potion [1]</b> (${player.potions} left) → +8 HP, but it spends your turn.`);
  if (options.length === 0) {
    return '<div class="choice quiet"><b>THE WAY IS OPEN.</b> Explore: gear gates the dangers ahead — read the clue, mind the pack limit (3).</div>';
  }
  return `<div class="choice"><div class="choicehead">TACTICAL CHOICE — this ordinary encounter can end several ways:</div>${options.slice(0, 4).map((o) => `<div class="option">▸ ${o}</div>`).join('')}</div>`;
}

function swapHtml(state) {
  if (!state.prompt || state.prompt.kind !== 'swap') return '';
  const item = state.prompt.item;
  const gear = GEAR[item.id];
  const choices = state.player.gear.map((id, i) => {
    const g = GEAR[id];
    return `<div class="swapoption"><b>[${i + 1}]</b> Leave the <b>${esc(g.name)}</b> ${esc(g.glyph)} — ${esc(g.gate)}</div>`;
  }).join('');
  return `<div class="overlay swapoverlay"><div class="card swapcard"><div class="swaphead">PACK FULL (3/3) — GEAR IS A DECISION</div>
    <div>Take the <b>${esc(gear.name)}</b> ${esc(gear.glyph)}? ${esc(gear.desc)} <b>${esc(gear.gate)}</b></div>
    ${choices}
    <div class="swapoption"><b>[Esc]</b> Leave the ${esc(gear.name)} and keep your pack as it is.</div></div></div>`;
}

function legendHtml() {
  const rows = [
    ['@ w r a s Y c B', 'you · the hunters'],
    ['# ^ T', 'rock · boulder · pine = cover'],
    ['= ~ ,', 'ice · water · scree'],
    ['(space)', 'chasm pit'],
    ['- X "', 'bridge · cracked · bramble'],
    ['& i v ( / o A %', 'the gear'],
    ['! : *', 'potion · stones · objective'],
    ['> < + ?', 'onward · back · Gate · clue'],
  ];
  return `<div class="legendgrid">${rows.map(([g, t]) => `<div class="legendrow"><span class="legendglyph">${esc(g)}</span> ${esc(t)}</div>`).join('')}</div>`;
}

function titleHtml(state) {
  return `<div class="overlay"><div class="card">
    <pre class="asciiart">          /\\
         /  \\
   /\\   / /\\ \\
  /  \\ / /  \\ \\
 /____\\/____\\__\\</pre>
    <h1>WHEN THE MOUNTAIN CALLS</h1>
    <div class="subtitle">The ASCII Roguelike — nine regions, one @, one quest, and the way back is never the way you came.</div>
    <div class="brief"><b>Seed ${state.seed}</b> · <b>${esc(state.quest.title)}</b><br>${esc(state.quest.objective)}<br><i>${esc(state.quest.clue)}</i></div>
    <div class="brief">Keyboard turns. Bump to strike, Shift+move to push, Space to brace, T to throw stones. Gear gates danger and the pack holds only 3 pieces — choose. Death ends the run.</div>
    <button id="beginBtn" class="bigbtn">BEGIN THE CLIMB (Enter)</button>
    <button id="seedBtn" class="bigbtn ghost">Next seed (${state.seed + 1})</button>
    <div class="credits">Art: original ASCII glyphs and colours drawn in code by ban10ultra-ui (@ban-10) — no external art packs used. Hand-written ES modules; no libraries.</div>
  </div></div>`;
}

function outcomeHtml(state) {
  const o = state.outcome;
  if (!o) return '';
  const rows = [
    ['Seed', o.seed], ['Quest', o.questTitle], ['Quest done', o.questDone ? 'yes' : 'no'],
    ['Ended in', `Region ${o.region} — ${o.regionName}`], ['Turns', o.turns],
    ['Regions seen', `${o.regionsVisited} of 9`], ['Hunters felled', o.kills],
    ['Gear carried', o.gear.length ? o.gear.join(', ') : 'none'], ['HP left', o.hpLeft],
  ];
  return `<div class="overlay"><div class="card">
    <pre class="asciiart">          /\\
         /@ \\
   /\\   / /\\ \\
  /  \\ / /  \\ \\
 /____\\/____\\__\\</pre>
    <h1>${esc(o.headline)}</h1>
    <div class="subtitle">${esc(o.summary)}</div>
    <div class="report">${rows.map(([k, v]) => `<div class="reportrow"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
    <div class="brief">Permadeath: death ends the run, and the run reports its outcome — this report. The same seed always deals the same pass, quest and clue.</div>
    <button id="retryBtn" class="bigbtn">RETRY SEED ${o.seed} (Enter)</button>
    <button id="newSeedBtn" class="bigbtn ghost">New seed ${o.seed + 1} (R)</button>
    <div class="credits">Art: original ASCII glyphs and colours drawn in code by ban10ultra-ui (@ban-10) — no external art packs used.</div>
  </div></div>`;
}

function helpHtml() {
  return `<div class="overlay"><div class="card">
    <h1>HOW TO CROSS THE PASS</h1>
    <div class="brief">
      <b>Move</b> Arrow keys / WASD / HJKL, diagonals Q E Z C. <b>Bump</b> an enemy to strike it.<br>
      <b>Shift+move</b> pushes: into a pit it dies, into rock it stuns, onto ice it slides.<br>
      <b>Space</b> brace (halve next damage, +1 stamina). <b>T</b> then a direction throws a stone (range 6).<br>
      <b>1</b> drink potion (+8 HP, spends the turn). <b>2</b> then a direction uses Oil. <b>3</b> raises the Torch.<br>
      <b>G</b> pick up / read. <b>&gt;</b> and <b>&lt;</b> tiles travel between regions. Click a neighbouring tile to move or strike.<br><br>
      Every hunter shows its next intent. Red tiles are where pain lands next turn — be elsewhere, or make the terrain fight for you.
      Gear gates danger: Rope for the bridge, Torch for the Hollow, Crampons for ice, Cloak for cold, Pickaxe for cracked rock, Salt for ward-stones, Oil for the beast. The pack holds 3.
      Finish the quest at the summit, then cross the changed pass back to the Gate +. Death ends the run.
    </div>
    <button id="helpClose" class="bigbtn">BACK TO THE PASS (Esc)</button>
  </div></div>`;
}

/** Draw the whole game for the current state into the page. */
export function render(state, ui) {
  const region = currentRegion(state);
  const player = state.player;
  const phaseText = state.phase === 'return' ? 'RETURN — THE PASS HAS CHANGED' : 'OUTWARD CLIMB';
  document.getElementById('topbar').innerHTML =
    `<span class="title">WHEN THE MOUNTAIN CALLS</span>` +
    `<span class="stat">Seed <b>${state.seed}</b></span>` +
    `<span class="stat">Region <b>${state.regionIndex + 1}/9 ${esc(region.name)}</b></span>` +
    `<span class="stat">Turn <b>${state.turn}</b></span>` +
    `<span class="stat phase ${state.phase}">${phaseText}</span>`;

  document.getElementById('statusbar').innerHTML =
    `<span class="hp">HP <span class="hpbar">${hpBar(player)}</span> ${player.hp}/${player.maxHp}${player.braced ? ' · BRACED' : ''}</span>` +
    `<span class="stat">Stamina ${'◆'.repeat(player.stamina)}${'◇'.repeat(Math.max(0, player.maxStamina - player.stamina))}</span>` +
    `<span class="stat">Potions ! ×${player.potions}</span>` +
    `<span class="stat">Stones : ×${player.stones}</span>` +
    (region.cold || (state.phase === 'return' && state.regionIndex >= 4) ? `<span class="stat warn">Cold: ${hasGear(player, 'cloak') ? 'Cloak holds' : `bites in ${Math.max(0, (region.coldFaster ? 4 : 8) - state.coldCounter)} turns`}</span>` : '') +
    (ui.aim ? `<span class="stat warn">AIM ${ui.aim === 'throw' ? 'STONE' : 'OIL'}: press a direction (Esc cancels)</span>` : '');

  document.getElementById('map').innerHTML = mapHtml(state);
  document.getElementById('choice').innerHTML = state.prompt ? '' : choiceHtml(state);

  document.getElementById('panel').innerHTML =
    `<div class="box quest"><div class="boxhead">QUEST — ${esc(state.quest.title)}</div><div>${esc(state.quest.objective)}</div><div class="progress">${esc(questProgress(state))}</div></div>` +
    `<div class="box clue"><div class="boxhead">THE TRUE CLUE (carved at the Gate)</div><div>${esc(state.quest.clue)}</div></div>` +
    `<div class="box"><div class="boxhead">GEAR — PACK ${player.gear.length}/${PACK_SIZE} (gear gates danger)</div>${gearHtml(state)}</div>` +
    `<div class="box"><div class="boxhead">HUNTER INTENTS — what happens next turn</div>${intentsHtml(state)}</div>` +
    `<div class="box"><div class="boxhead">THE PASS — nine connected regions</div>${mountainHtml(state)}</div>` +
    (state.phase === 'return' && region.changed
      ? `<div class="box changed"><div class="boxhead">WHAT CHANGED HERE — the return journey</div>${region.changes.map((c) => `<div>▸ ${esc(c)}</div>`).join('')}</div>`
      : `<div class="box"><div class="boxhead">LEGEND</div>${legendHtml()}</div>`);

  document.getElementById('log').innerHTML = state.log.slice(-3).map((line) => `<div class="logline">${esc(line)}</div>`).join('');
  document.getElementById('overlay').innerHTML =
    state.screen === 'title' ? titleHtml(state)
      : state.screen === 'outcome' ? outcomeHtml(state)
        : ui.showHelp ? helpHtml()
          : swapHtml(state);

  const status = document.getElementById('status');
  if (status) status.textContent = `Region ${state.regionIndex + 1}, ${region.name}. HP ${player.hp}. ${questProgress(state)}`;
}

export { TILE_LABEL };
