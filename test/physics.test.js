import assert from 'node:assert/strict';
import test from 'node:test';
import { aimPoint, BALL_RADIUS, createPhysics, GUTTER_BALL_LIMIT, GUTTER_X, LANE_EDGE, PIT_BACK, PIT_DEPTH, PIT_ENTRY, PIN_Z } from '../src/physics.js';

const fullRack = Array(10).fill(true);

function play(shot, checkStep) {
  const physics = createPhysics();
  physics.reset(fullRack);
  physics.launch(shot);
  let previousZ = physics.ball.position.z;
  for (let step = 0; step < 1000; step++) {
    const standing = physics.advance(1 / 120);
    const { x, y, z } = physics.ball.position;
    assert.ok(z >= previousZ - 0.0001, 'The ball should never roll toward the bowler');
    checkStep({ x, y, z }, physics);
    previousZ = z;
    if (standing) {
      assert.ok(z > PIT_ENTRY && z < PIT_BACK);
      assert.ok(Math.abs(y - (BALL_RADIUS - PIT_DEPTH)) < 0.01);
      return standing;
    }
  }
  assert.fail('The roll never reached the pit');
}

test('pin contact leaves the ball on its line until it drops into the pit', () => {
  const shot = { position: -0.12, angle: 0.005, power: 0.75, hook: 0 };
  const standing = play(shot, ({ x, y, z }) => {
    if (z >= PIN_Z && z < PIT_ENTRY) {
      assert.ok(Math.abs(x - aimPoint(z, shot)) < 0.035);
      assert.ok(y < BALL_RADIUS + 0.04);
    }
  });
  assert.ok(standing.some((pin) => !pin));
});

test('both gutters hold the ball through the pin deck', () => {
  for (const side of [-1, 1]) {
    const shot = { position: side * 0.77, angle: side * 0.115, power: 0.75, hook: -side * 0.35 };
    const standing = play(shot, ({ x, z }) => {
      if (z >= PIN_Z) assert.ok(Math.abs(x - side * GUTTER_X) < 0.07);
    });
    assert.deepEqual(standing, fullRack);
  }
});

test('both gutters admit the ball up to their outer rail and retain it to the pit', () => {
  for (const side of [-1, 1]) {
    let peak = 0;
    let lowestInGutter = Infinity;
    const standing = play(
      { position: side * 0.77, angle: side * 0.115, power: 1, hook: side },
      ({ x, y, z }) => {
        peak = Math.max(peak, side * x);
        if (side * x > LANE_EDGE && z < PIT_ENTRY) lowestInGutter = Math.min(lowestInGutter, y);
      },
    );
    assert.ok(peak > GUTTER_X, 'Outward shots can use the far side of the gutter');
    assert.ok(Math.abs(peak - GUTTER_BALL_LIMIT) < 0.001);
    assert.ok(lowestInGutter < 0, 'The ball should drop below the lane surface');
    assert.deepEqual(standing, fullRack);
  }
});

test('a full-power strike topples the rack without sending pins flying', () => {
  const standing = play({ position: 0.17, angle: 0, power: 1, hook: 0 }, (_, physics) => {
    for (const pin of physics.pins) {
      pin.updateAABB();
      const { lowerBound, upperBound } = pin.aabb;
      if (lowerBound.z < PIT_ENTRY && lowerBound.x < LANE_EDGE && upperBound.x > -LANE_EDGE) {
        assert.ok(lowerBound.y <= 0.096, 'The bottom of a pin stays near the deck');
      }
    }
  });
  assert.equal(standing.filter(Boolean).length, 0);
});

test('the ball rolls through the rack without pausing even at low power', () => {
  for (const power of [0.2, 0.75, 1]) {
    let approachSpeed;
    let previousZ;
    let crossedRack = false;
    const standing = play({ position: 0, angle: 0, power, hook: 0 }, ({ z }, physics) => {
      if (z >= PIN_Z - 0.6 && approachSpeed === undefined) approachSpeed = physics.ball.velocity.z;
      if (previousZ >= PIN_Z - 0.4 && previousZ < PIT_ENTRY) {
        crossedRack = true;
        assert.ok((z - previousZ) * 120 >= approachSpeed * 0.78, 'The ball must keep rolling through contact');
      }
      previousZ = z;
    });
    assert.ok(crossedRack);
    assert.ok(standing.some((pin) => !pin));
  }
});
