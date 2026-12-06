import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aimGuideLayout, aimGuideTaper, alleyLaunchPower, GUIDE_END, GUIDE_START, MAX_GUIDE_DOTS, originalLaneX,
  ORIGINAL_BALL_START, ORIGINAL_HEAD_PIN, ORIGINAL_LANE_SPACING, singleAlleyZ,
} from '../src/lane-layout.js';
import { GUTTER_BALL_LIMIT, GUTTER_X, LANE_EDGE, PIN_Z, RACK, START_Z } from '../src/physics.js';

test('the original models keep the playable pin rack and gutters inside their lane', () => {
  assert.equal(originalLaneX(0), 0);
  assert.equal(originalLaneX(LANE_EDGE), 0.5334);
  assert.equal(originalLaneX(GUTTER_X), 0.6563);
  assert.equal(originalLaneX(-GUTTER_X), -0.6513);
  for (const { x } of RACK) assert.ok(Math.abs(originalLaneX(x)) <= 0.3871);
  for (const x of [-GUTTER_X, GUTTER_X]) {
    assert.ok(Math.abs(originalLaneX(x)) + 0.108 < ORIGINAL_LANE_SPACING / 2);
  }
});

test('the ball fits between the outer gutter lips at the rail limit', () => {
  assert.ok(originalLaneX(GUTTER_BALL_LIMIT) + 0.108 < 0.7782);
  assert.ok(originalLaneX(-GUTTER_BALL_LIMIT) - 0.108 > -0.7732);
});

test('both rendered lanes have the same release-to-headpin distance', () => {
  assert.ok(Math.abs(singleAlleyZ(PIN_Z) - singleAlleyZ(START_Z) - (ORIGINAL_HEAD_PIN - ORIGINAL_BALL_START)) < 1e-12);
});

test('higher power packs the dotted guide closer without moving its endpoints', () => {
  const low = aimGuideLayout(0.2);
  const classic = aimGuideLayout(0.75);
  const high = aimGuideLayout(1);
  assert.equal(high.count, MAX_GUIDE_DOTS);
  assert.ok(low.count < classic.count && classic.count < high.count);
  assert.ok(low.spacing > classic.spacing && classic.spacing > high.spacing);
  for (const { count, spacing } of [low, classic, high]) {
    assert.ok(Math.abs(GUIDE_START + (count - 1) * spacing - GUIDE_END) < 1e-12);
  }
  assert.equal(aimGuideTaper(GUIDE_START), 1);
  assert.ok(aimGuideTaper(GUIDE_END) < 0.3);
});

test('each alley maps the displayed power to its own launch range', () => {
  for (const [isOriginal, limit] of [[true, 0.5], [false, 0.75]]) {
    assert.equal(alleyLaunchPower(0.2, isOriginal), 0.2);
    assert.equal(alleyLaunchPower(1, isOriginal), limit);
    assert.ok(Math.abs(alleyLaunchPower(0.6, isOriginal) - (0.2 + limit) / 2) < 1e-12);
  }
});
