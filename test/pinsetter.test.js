import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame, getTurn } from '../src/scoring.js';
import {
  ballIndicators, ORIGINAL_FASCIA_BACK, ORIGINAL_SWEEP_START, pinsetterCycle,
  SINGLE_COVER_FRONT, SINGLE_FASCIA_BACK, SINGLE_FASCIA_FRONT, SINGLE_SWEEP_START,
} from '../src/pinsetter.js';

const remaining = [true, true, false];

test('the first-ball lamps distinguish the active lane and the second-ball lamps match', () => {
  assert.deepEqual(ballIndicators(0), [false, false]);
  assert.deepEqual(ballIndicators(1), [true, false]);
  assert.deepEqual(ballIndicators(2), [true, true]);
  assert.deepEqual(ballIndicators(3), [true, true]);
});

test('the pickup saves standing pins only when the next shot reuses them', () => {
  const game = createGame();
  game[0].push(8);
  assert.equal(pinsetterCycle(getTurn(game), remaining, true), 'lift-and-sweep');
  assert.equal(pinsetterCycle(getTurn(game), remaining, false), 'idle');
  game[0].push(0);
  assert.equal(pinsetterCycle(getTurn(game), remaining, false), 'sweep');
  assert.equal(pinsetterCycle(null, remaining, true), 'sweep');
});

test('a tenth-frame bonus either preserves the rack or sweeps it for a fresh one', () => {
  const game = createGame();
  for (let i = 0; i < 9; i++) game[i].push(0, 0);
  game[9].push(10, 8);
  assert.equal(getTurn(game).ball, 3);
  assert.equal(pinsetterCycle(getTurn(game), remaining, true), 'lift-and-sweep');
  game[9][1] = 10;
  assert.equal(pinsetterCycle(getTurn(game), [], true), 'sweep');
});

test('the sweep bars start behind their cabinet faces', () => {
  const halfDepth = 0.13 / 2;
  assert.ok(ORIGINAL_SWEEP_START - halfDepth * 0.45 > ORIGINAL_FASCIA_BACK);
  assert.ok(SINGLE_SWEEP_START - halfDepth > SINGLE_FASCIA_BACK);
});

test('the Single Alley housing starts behind the green fascia', () => {
  assert.ok(SINGLE_FASCIA_FRONT < SINGLE_FASCIA_BACK);
  assert.ok(SINGLE_FASCIA_BACK < SINGLE_COVER_FRONT);
});
