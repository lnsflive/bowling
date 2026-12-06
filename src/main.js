import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import { createGame, getFrameMarks, getScores, getTurn } from './scoring.js';

const byId = (id) => document.getElementById(id);
const canvas = byId('lane');
const lane = canvas.closest('section');
const mode = byId('mode');
const timing = byId('timing');
const manual = byId('manual');
const fieldset = byId('shot');
const bowl = byId('bowl');
const newGame = byId('new-game');
const home = byId('home');
const gameView = byId('game');
const gameActions = byId('game-actions');
const homeStatus = byId('home-status');
const choices = [...home.querySelectorAll('[data-alley]')];
const status = byId('status');
const callout = byId('callout');
const aim = byId('aim');
const power = byId('power');
const hook = byId('hook');

const pinDots = [];
for (let row = 3; row >= 0; row--) {
  const container = document.createElement('div');
  container.className = 'pin-row';
  for (let column = 0; column <= row; column++) {
    const dot = document.createElement('i');
    dot.className = 'pin-dot';
    dot.setAttribute('aria-hidden', 'true');
    pinDots[row * (row + 1) / 2 + column] = dot;
    container.append(dot);
  }
  byId('pin-map').append(container);
}

const frameCells = Array.from({ length: 10 }, (_, frame) => {
  const header = document.createElement('th');
  header.scope = 'col';
  header.textContent = frame + 1;
  byId('frame-numbers').append(header);

  const rollCell = document.createElement('td');
  const marks = document.createElement('div');
  marks.className = 'marks';
  const rolls = Array.from({ length: frame === 9 ? 3 : 2 }, () => document.createElement('span'));
  marks.append(...rolls);
  rollCell.append(marks);
  byId('frame-rolls').append(rollCell);

  const score = document.createElement('td');
  score.className = 'frame-total';
  byId('frame-scores').append(score);
  return { header, rollCell, rolls, score };
});

const fullRack = () => Array(10).fill(true);
const countStanding = (pins) => pins.filter(Boolean).length;
let game = createGame();
let turn = getTurn(game);
let standing = fullRack();
let phase = 'home';
let phaseStart = 0;
let lockedPosition = 0;
let alley;
let alleyPromise;

function describeDirection(value, center) {
  if (!value) return center;
  return `${Math.abs(value)}% ${value < 0 ? 'left' : 'right'}`;
}

function manualShot() {
  const direction = Number(aim.value) / 100;
  return { position: direction * 0.68, angle: direction * 0.103, power: Number(power.value) / 100, hook: Number(hook.value) / 100 };
}

function updateManual() {
  byId('aim-value').value = describeDirection(Number(aim.value), 'Center');
  byId('power-value').value = power.value + '%';
  byId('hook-value').value = describeDirection(Number(hook.value), 'Straight');
  if (phase === 'manual') alley.setAim(manualShot(), true);
}

function timedShot(now) {
  const elapsed = (now - phaseStart) / 1000;
  const marker = Math.sin(elapsed * (phase === 'position' ? 2.55 : 2.9));
  return {
    marker,
    position: phase === 'position' ? marker * 0.77 : lockedPosition,
    angle: phase === 'angle' ? marker * 0.115 : 0,
    power: 0.75,
    hook: 0,
  };
}

function animateTiming() {
  if (phase === 'position' || phase === 'angle') {
    const shot = timedShot(performance.now());
    byId('timing-marker').style.left = (shot.marker + 1) * 50 + '%';
    alley.setAim(shot, phase === 'angle');
  }
  requestAnimationFrame(animateTiming);
}

function paintScorecard() {
  const scores = getScores(game);
  for (const [frame, cell] of frameCells.entries()) {
    const active = frame === turn?.frame;
    const marks = getFrameMarks(game[frame], frame);
    cell.header.classList.toggle('is-current', active);
    cell.rollCell.classList.toggle('is-current', active);
    cell.score.classList.toggle('is-current', active);
    if (active) cell.header.setAttribute('aria-current', 'step');
    else cell.header.removeAttribute('aria-current');
    cell.rolls.forEach((roll, ball) => { roll.textContent = marks[ball] ?? ''; });
    cell.score.textContent = scores[frame] ?? '';
  }
  byId('total').textContent = scores.filter((score) => score !== null).at(-1) ?? 0;
  byId('turn').textContent = turn
    ? `Frame ${String(turn.frame + 1).padStart(2, '0')} / Ball ${turn.ball}`
    : 'Game complete';
}

function paintPins() {
  const remaining = countStanding(standing);
  byId('pin-map').setAttribute('aria-label', `${remaining} ${remaining === 1 ? 'pin' : 'pins'} standing`);
  pinDots.forEach((dot, i) => { dot.classList.toggle('down', !standing[i]); });
}

function showAction(text) {
  bowl.firstChild.textContent = text + ' ';
}

function readyShot() {
  const classic = mode.value === 'timed';
  phase = classic ? 'position' : 'manual';
  phaseStart = performance.now();
  fieldset.disabled = false;
  mode.disabled = false;
  timing.hidden = !classic;
  manual.hidden = classic;
  lane.dataset.ready = String(classic);
  status.textContent = classic ? 'Choose where to start the ball.' : 'Adjust the shot, then roll.';
  byId('timing-label').textContent = 'Position';
  byId('timing-step').textContent = '1 / 2';
  byId('keys').innerHTML = classic ? '<kbd>Space</kbd> or click the lane' : '<kbd>←</kbd> <kbd>→</kbd> Aim <span></span> <kbd>Space</kbd> Roll';
  showAction(classic ? 'Lock position' : 'Roll ball');
  if (classic) alley.setAim(timedShot(phaseStart), false);
  else updateManual();
}

function startGame() {
  game = createGame();
  turn = getTurn(game);
  standing = fullRack();
  aim.value = 0;
  power.value = 75;
  hook.value = 0;
  callout.hidden = true;
  alley.rack(standing, turn.ball);
  paintPins();
  paintScorecard();
  readyShot();
}

function takeShot() {
  if (phase === 'position') {
    lockedPosition = timedShot(performance.now()).position;
    phase = 'angle';
    phaseStart = performance.now();
    byId('timing-label').textContent = 'Release angle';
    byId('timing-step').textContent = '2 / 2';
    status.textContent = 'Roll when the guide lines up.';
    showAction('Roll ball');
    return;
  }
  if (phase !== 'angle' && phase !== 'manual') return;
  const shot = phase === 'angle' ? timedShot(performance.now()) : manualShot();
  phase = 'rolling';
  fieldset.disabled = true;
  mode.disabled = true;
  lane.dataset.ready = 'false';
  status.textContent = 'Ball in motion…';
  alley.roll(shot);
}

function scoreRoll(remaining) {
  const pins = countStanding(standing) - countStanding(remaining);
  standing = remaining;
  const rolls = game[turn.frame];
  rolls.push(pins);
  const mark = getFrameMarks(rolls, turn.frame).at(-1);
  const result = mark === 'X' ? 'Strike!' : mark === '/' ? 'Spare!' : `${pins} ${pins === 1 ? 'pin' : 'pins'} down`;
  callout.textContent = result;
  callout.hidden = false;
  status.textContent = result;
  paintPins();
  // Keep the current frame active during the pinsetter cycle.
  paintScorecard();
  return getTurn(game);
}

function nextTurn() {
  turn = getTurn(game);
  paintScorecard();
  callout.hidden = true;
  if (!turn) {
    phase = 'complete';
    alley.finish();
    status.textContent = `Game complete. Final score ${byId('total').textContent}.`;
    return;
  }
  if (turn.freshRack) standing = fullRack();
  alley.rack(standing, turn.ball);
  paintPins();
  readyShot();
}

function showBallReturn() {
  callout.hidden = true;
  status.textContent = 'Ball returning…';
}

async function enterAlley(choice) {
  choices.forEach((button) => { button.disabled = true; });
  homeStatus.textContent = 'Opening the alley…';
  gameView.hidden = false;
  gameView.style.visibility = 'hidden';
  try {
    alleyPromise ??= import('./alley.js').then(({ createAlley }) =>
      createAlley(canvas, scoreRoll, showBallReturn, nextTurn));
    alley = await alleyPromise;
    alley.selectAlley(choice.dataset.alley);
    byId('alley-name').textContent = choice.querySelector('.choice-name').textContent;
    home.hidden = true;
    gameActions.hidden = false;
    gameView.style.visibility = '';
    startGame();
    bowl.focus();
  } catch (error) {
    console.error(error);
    alleyPromise = undefined;
    gameView.hidden = true;
    homeStatus.textContent = 'The alley could not load. Check your connection and try again.';
  } finally {
    choices.forEach((button) => { button.disabled = false; });
  }
}

for (const choice of choices) {
  choice.addEventListener('click', () => enterAlley(choice));
}

byId('change-alley').addEventListener('click', () => {
  phase = 'home';
  alley.pause();
  gameView.hidden = true;
  gameActions.hidden = true;
  homeStatus.textContent = '';
  home.hidden = false;
  choices[0].focus();
});

animateTiming();

newGame.addEventListener('click', startGame);
mode.addEventListener('change', readyShot);
bowl.addEventListener('click', takeShot);
canvas.addEventListener('click', () => {
  if (phase === 'position' || phase === 'angle') takeShot();
});
for (const input of [aim, power, hook]) input.addEventListener('input', updateManual);
window.addEventListener('keydown', (event) => {
  if (phase === 'home' || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
  const isControl = event.target.closest?.('button, input, select');
  if (event.code === 'Space' && !isControl && !fieldset.disabled) {
    event.preventDefault();
    if (!event.repeat) takeShot();
  }
  if (phase === 'manual' && !isControl && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault();
    aim.value = Number(aim.value) + (event.key === 'ArrowLeft' ? -4 : 4);
    updateManual();
  }
});
