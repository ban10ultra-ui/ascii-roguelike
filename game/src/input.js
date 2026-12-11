// input.js — keyboard and mouse turns. Arrows/WASD/HJKL move (bump strikes,
// Shift+move pushes), Space braces, T aims a thrown stone, 1 drinks, 2 aims
// oil, 3 raises the torch, G reads or picks up. Clicking a neighbouring
// tile does the same as pressing toward it.

const DIRS = {
  ArrowUp: [0, -1], w: [0, -1], k: [0, -1],
  ArrowDown: [0, 1], s: [0, 1], j: [0, 1],
  ArrowLeft: [-1, 0], a: [-1, 0], h: [-1, 0],
  ArrowRight: [1, 0], d: [1, 0], l: [1, 0],
  q: [-1, -1], y: [-1, -1],
  e: [1, -1], u: [1, -1],
  z: [-1, 1], b: [-1, 1],
  c: [1, 1], n: [1, 1],
};

/**
 * Wire keyboard, buttons and map clicks to the game. `hooks` supplies the
 * current state and ui object plus act(action), rerender() and newRun(seed).
 */
export function attachInput(hooks) {
  const { getState, ui, act, rerender, newRun } = hooks;

  document.addEventListener('keydown', (event) => {
    const state = getState();
    const key = event.key;
    if (state.screen === 'title') {
      if (key === 'Enter') { state.screen = 'play'; rerender(); }
      return;
    }
    if (state.screen === 'outcome') {
      if (key === 'Enter') newRun(state.seed);
      if (key === 'r' || key === 'R') newRun(state.seed + 1);
      return;
    }
    if (ui.showHelp) {
      if (key === 'Escape' || key === '?') { ui.showHelp = false; rerender(); }
      return;
    }
    if (state.prompt && state.prompt.kind === 'swap') {
      if (key === '1' || key === '2' || key === '3') act({ kind: 'swap', index: Number(key) - 1 });
      else if (key === 'Escape') act({ kind: 'swap', index: -1 });
      return;
    }
    const lower = key.length === 1 ? key.toLowerCase() : key;
    const dir = DIRS[key] || DIRS[lower];
    if (ui.aim) {
      if (key === 'Escape') { ui.aim = null; rerender(); return; }
      if (dir) {
        const kind = ui.aim;
        ui.aim = null;
        act({ kind, dx: dir[0], dy: dir[1] });
      }
      return;
    }
    if (dir) {
      event.preventDefault();
      act({ kind: 'move', dx: dir[0], dy: dir[1], push: event.shiftKey });
      return;
    }
    switch (lower) {
      case ' ':
      case '.':
        event.preventDefault();
        act({ kind: 'brace' });
        break;
      case 't':
        ui.aim = 'throw';
        rerender();
        break;
      case '1':
        act({ kind: 'potion' });
        break;
      case '2':
        ui.aim = 'oil';
        rerender();
        break;
      case '3':
        act({ kind: 'torch' });
        break;
      case 'g':
        act({ kind: 'interact' });
        break;
      case '?':
        ui.showHelp = true;
        rerender();
        break;
      case 'r':
        newRun(state.seed);
        break;
      default:
        break;
    }
  });

  document.getElementById('map').addEventListener('click', (event) => {
    const state = getState();
    if (state.screen !== 'play' || ui.showHelp) return;
    const cell = event.target.closest('.cell');
    if (!cell) return;
    const row = cell.parentElement;
    const x = Array.from(row.children).indexOf(cell);
    const y = Array.from(row.parentElement.children).indexOf(row);
    const dx = Math.sign(x - state.player.x);
    const dy = Math.sign(y - state.player.y);
    if (dx === 0 && dy === 0) { act({ kind: 'interact' }); return; }
    if (ui.aim) {
      const kind = ui.aim;
      ui.aim = null;
      act({ kind, dx, dy });
      return;
    }
    if (Math.max(Math.abs(x - state.player.x), Math.abs(y - state.player.y)) <= 1) {
      act({ kind: 'move', dx, dy, push: event.shiftKey });
    }
  });

  document.addEventListener('click', (event) => {
    const state = getState();
    const id = event.target.id;
    if (id === 'beginBtn') { state.screen = 'play'; rerender(); }
    else if (id === 'seedBtn') newRun(state.seed + 1, true);
    else if (id === 'retryBtn') newRun(state.seed);
    else if (id === 'newSeedBtn') newRun(state.seed + 1);
    else if (id === 'helpClose') { ui.showHelp = false; rerender(); }
    else if (id === 'btnBrace') act({ kind: 'brace' });
    else if (id === 'btnThrow') { ui.aim = 'throw'; rerender(); }
    else if (id === 'btnPotion') act({ kind: 'potion' });
    else if (id === 'btnOil') { ui.aim = 'oil'; rerender(); }
    else if (id === 'btnTorch') act({ kind: 'torch' });
    else if (id === 'btnHelp') { ui.showHelp = true; rerender(); }
    else if (id === 'btnRestart') newRun(state.seed);
  });
}
