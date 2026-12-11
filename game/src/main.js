// main.js — boot: read the seed (and screenshot scene) from the URL, build
// the run, wire input, and draw. Turns are driven entirely by input; this
// module only connects state, combat and render.

import { newGame } from './state.js';
import { playerAction } from './combat.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
let state = newGame(Number.isFinite(seedParam) && seedParam > 0 ? seedParam : 12);
const ui = { aim: null, showHelp: false };

const shot = params.get('shot');
if (shot) {
  stageShot(shot, state);
  if (state.screen === 'title') state.screen = 'play';
} else {
  state.screen = 'title';
}

function rerender() {
  render(state, ui);
}

function act(action) {
  playerAction(state, action);
  rerender();
}

function newRun(seed, toTitle = false) {
  state = newGame(seed);
  state.screen = toTitle ? 'title' : 'play';
  ui.aim = null;
  ui.showHelp = false;
  rerender();
}

attachInput({
  getState: () => state,
  ui,
  act,
  rerender,
  newRun,
});

rerender();
