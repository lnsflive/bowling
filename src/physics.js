import { Body, Box, Material, Sphere, Vec3, World } from 'cannon-es';

export const START_Z = 0.75;
export const PIN_Z = 18.2;
export const BALL_RADIUS = 0.27;
export const LANE_EDGE = 1.72;
export const GUTTER_X = 2.10;
export const GUTTER_OUTER_EDGE = 2.40;
export const GUTTER_DEPTH = 0.35;
export const GUTTER_BALL_LIMIT = GUTTER_OUTER_EDGE - BALL_RADIUS;
export const PIT_ENTRY = 20.10;
export const PIT_BACK = 23.5;
export const PIT_DEPTH = 1.42;
export const PIN_CENTER = 0.30;
export const RACK = Array.from({ length: 4 }, (_, row) =>
  Array.from({ length: row + 1 }, (_, column) => ({
    x: (column - row / 2) * 0.53,
    z: PIN_Z + row * 0.46,
  })),
).flat();

const ballGroup = 1;
const pinGroup = 2;
const surfaceGroup = 4;
const pitGroup = 8;
const maxPinHop = 0.095;
const pinDeckStart = PIN_Z - 0.52;
const pinDeckCarry = 0.8;
const hookStart = 5;
const hookLength = PIN_Z - hookStart;
const stepSize = 1 / 120;
const upright = new Vec3(0, 1, 0);

function hookProgress(z) {
  return Math.max(0, (z - hookStart) / hookLength);
}

export function aimPoint(z, { position, angle, hook }) {
  return position + angle * (z - START_Z) + hook * 1.65 * hookProgress(z) ** 2;
}

export function createPhysics() {
  const world = new World({ gravity: new Vec3(0, -9.81, 0), allowSleep: true });
  world.solver.iterations = 12;
  world.defaultContactMaterial.friction = 0.20;
  world.defaultContactMaterial.restitution = 0.01;

  function staticBox(x, y, z, width, height, depth, mask = ballGroup | pinGroup, group = surfaceGroup) {
    const body = new Body({
      position: new Vec3(x, y, z),
      shape: new Box(new Vec3(width / 2, height / 2, depth / 2)),
      collisionFilterGroup: group,
      collisionFilterMask: mask,
    });
    world.addBody(body);
  }

  const floorStart = -2.2;
  const floorLength = PIT_ENTRY - floorStart;
  const floorCenter = floorStart + floorLength / 2;
  staticBox(0, -0.14, floorCenter, LANE_EDGE * 2, 0.28, floorLength);
  staticBox(0, -GUTTER_DEPTH - 0.15, floorCenter, 5.0, 0.30, floorLength);
  const pitLength = PIT_BACK - PIT_ENTRY;
  staticBox(0, -PIT_DEPTH - 0.15, PIT_ENTRY + pitLength / 2, 5.0, 0.30, pitLength, ballGroup | pinGroup, pitGroup);
  for (const side of [-1, 1]) {
    const rail = side * (GUTTER_OUTER_EDGE + 0.08);
    staticBox(rail, -0.05, floorCenter, 0.16, 1.05, floorLength);
    staticBox(rail, -0.55, PIT_ENTRY + pitLength / 2, 0.16, 1.8, pitLength, pinGroup);
  }
  staticBox(0, -0.45, PIT_BACK, 5.2, 2.0, 0.30, pinGroup);

  const ball = new Body({
    mass: 7.26,
    material: new Material({ friction: 0, restitution: 0 }),
    shape: new Sphere(BALL_RADIUS),
    linearDamping: 0.04,
    angularDamping: 0.17,
    collisionFilterGroup: ballGroup,
    collisionFilterMask: pinGroup | surfaceGroup,
    allowSleep: false,
  });
  const pins = RACK.map(({ x, z }) => {
    const body = new Body({
      mass: 1.60,
      position: new Vec3(x, PIN_CENTER, z),
      linearDamping: 0.19,
      angularDamping: 0.37,
      collisionFilterGroup: pinGroup,
      collisionFilterMask: ballGroup | pinGroup | surfaceGroup | pitGroup,
    });
    body.addShape(new Box(new Vec3(0.082, 0.025, 0.082)), new Vec3(0, 0.025 - PIN_CENTER, 0));
    body.addShape(new Sphere(0.146), new Vec3(0, 0.23 - PIN_CENTER, 0));
    body.addShape(new Sphere(0.114), new Vec3(0, 0.37 - PIN_CENTER, 0));
    body.addShape(new Sphere(0.066), new Vec3(0, 0.57 - PIN_CENTER, 0));
    body.addShape(new Sphere(0.081), new Vec3(0, 0.73 - PIN_CENTER, 0));
    return body;
  });

  let activePins = pins;
  let shot = null;
  let accumulator = 0;

  function place(body, x, y, z) {
    body.position.set(x, y, z);
    body.quaternion.set(0, 0, 0, 1);
    body.velocity.setZero();
    body.angularVelocity.setZero();
    body.force.setZero();
    body.torque.setZero();
    body.aabbNeedsUpdate = true;
  }

  function reset(standing) {
    if (ball.world) world.removeBody(ball);
    activePins = pins.filter((pin, i) => {
      if (pin.world) world.removeBody(pin);
      if (!standing[i]) return false;
      place(pin, RACK[i].x, PIN_CENTER, RACK[i].z);
      world.addBody(pin);
      pin.sleep();
      return true;
    });
    shot = null;
    accumulator = 0;
  }

  function launch({ position, angle, power, hook }) {
    const speed = 7 + power * 12;
    place(ball, position, BALL_RADIUS + 0.015, START_Z);
    ball.collisionFilterMask = pinGroup | surfaceGroup;
    ball.velocity.set(angle * speed, 0, speed);
    ball.angularVelocity.set(speed / BALL_RADIUS, 0, -ball.velocity.x / BALL_RADIUS);
    world.addBody(ball);
    shot = { position, angle, hook, elapsed: 0, pitTime: 0, gutterSide: 0, deckSpeed: 0 };
  }

  function advance(seconds) {
    if (!shot) return null;
    accumulator += seconds;
    while (accumulator >= stepSize) {
      accumulator -= stepSize;
      shot.elapsed += stepSize;

      if (ball.position.z < PIT_ENTRY) {
        const before = ball.position.z;
        const nextZ = before + ball.velocity.z * stepSize;
        const nextLineX = aimPoint(nextZ, shot);
        if (!shot.gutterSide) {
          if (shot.deckSpeed === 0 && nextZ >= pinDeckStart) {
            shot.deckSpeed = ball.velocity.z * pinDeckCarry;
          }
          ball.velocity.x = (nextLineX - ball.position.x) / stepSize;
          if (Math.abs(nextLineX) >= LANE_EDGE) {
            shot.gutterSide = Math.sign(nextLineX);
            ball.collisionFilterMask = surfaceGroup;
          }
        } else {
          // The channel draws the ball toward its center. The outer rail limits its travel.
          const towardCenter = shot.gutterSide * GUTTER_X - ball.position.x;
          ball.velocity.x += (towardCenter * 31 - ball.velocity.x * 5.5) * stepSize;
        }

        world.step(stepSize);
        // Keep the ball moving through the rack, then let the pit absorb its speed.
        const carry = shot.gutterSide ? 0 : shot.deckSpeed;
        ball.position.z = Math.max(before + carry * stepSize, ball.position.z);
        if (shot.gutterSide) {
          const gutterX = shot.gutterSide * ball.position.x;
          const confined = Math.max(LANE_EDGE, Math.min(GUTTER_BALL_LIMIT, gutterX));
          ball.position.x = shot.gutterSide * confined;
          if (confined !== gutterX) ball.velocity.x = 0;
        } else {
          ball.position.x = aimPoint(ball.position.z, shot);
          ball.position.y = Math.min(ball.position.y, BALL_RADIUS + 0.025);
          ball.velocity.y = Math.min(ball.velocity.y, 0.20);
        }
        ball.aabbNeedsUpdate = true;
        ball.velocity.z = Math.max(ball.velocity.z, 1.55, carry);
      } else {
        shot.pitTime += stepSize;
        ball.collisionFilterMask = pitGroup;
        const { x, z } = ball.position;
        ball.velocity.x = 0;
        // The pit carpet absorbs forward motion without a rebound.
        ball.velocity.z = Math.max(0, Math.min(ball.velocity.z * 0.95, (PIT_BACK - 0.5 - z) * 8));
        ball.angularVelocity.scale(0.9, ball.angularVelocity);
        world.step(stepSize);
        ball.position.x = x;
        ball.position.z = Math.max(z, ball.position.z);
        ball.aabbNeedsUpdate = true;
      }

      for (const pin of activePins) {
        if (pin.sleepState === Body.SLEEPING) continue;
        pin.updateAABB();
        const { lowerBound, upperBound } = pin.aabb;
        const overlapsDeck = lowerBound.x < LANE_EDGE && upperBound.x > -LANE_EDGE;
        const floor = lowerBound.z >= PIT_ENTRY ? -PIT_DEPTH : overlapsDeck ? 0 : -GUTTER_DEPTH;
        const clearance = lowerBound.y - floor;
        if (clearance > maxPinHop) {
          pin.position.y -= clearance - maxPinHop;
          pin.velocity.y = Math.min(0, pin.velocity.y);
          pin.aabbNeedsUpdate = true;
        }
      }

      if (shot.pitTime >= 1.05 || shot.elapsed >= 10) {
        const result = pins.map((pin) => activePins.includes(pin)
          && pin.position.y > 0.16
          && pin.position.z < PIT_ENTRY
          && Math.abs(pin.position.x) < LANE_EDGE
          && pin.quaternion.vmult(upright).y > 0.8);
        shot = null;
        return result;
      }
    }
    return null;
  }

  return { ball, pins, reset, launch, advance };
}
