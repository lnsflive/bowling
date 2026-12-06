import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera.js';
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js';
import { PointLight } from '@babylonjs/core/Lights/pointLight.js';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture.js';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder.js';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Scene } from '@babylonjs/core/scene.js';
import { loadOriginalModels } from './original-alley.js';
import {
  ballIndicators, ORIGINAL_FASCIA_BACK, ORIGINAL_SWEEP_START, pinsetterCycle,
  SINGLE_COVER_FRONT, SINGLE_FASCIA_BACK, SINGLE_FASCIA_FRONT, SINGLE_SWEEP_START,
} from './pinsetter.js';
import {
  aimGuideLayout, aimGuideTaper, alleyLaunchPower, GUIDE_END, GUIDE_START, LANE_TRAVEL_SCALE, MAX_GUIDE_DOTS,
  originalLaneX, ORIGINAL_BALL_START, ORIGINAL_HEAD_PIN, ORIGINAL_LANE_SPACING, singleAlleyZ,
} from './lane-layout.js';
import { aimPoint, BALL_RADIUS, createPhysics, GUTTER_DEPTH, GUTTER_X, LANE_EDGE, PIT_BACK, PIT_DEPTH, PIT_ENTRY, PIN_CENTER, PIN_Z, RACK, START_Z } from './physics.js';

const hex = Color3.FromHexString;
const RETURN_START = 1.62;
const ORIGINAL_BALL_SCALE = 0.399;
const ORIGINAL_GUTTER_DEPTH = 0.122;
const PLAYER_APPROACH = 2.65;
const RETURN_END = 3.52;

function progress(time, start, end) {
  return Math.max(0, Math.min(1, (time - start) / (end - start)));
}

function smoothStep(t) {
  return t * t * (3 - 2 * t);
}

function woodTexture(scene) {
  const texture = new DynamicTexture('maple', { width: 512, height: 1024 }, scene, true);
  const ctx = texture.getContext();
  let seed = 53;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const boardWidth = 512 / 39;
  for (let board = 0; board < 39; board++) {
    const x = board * boardWidth;
    ctx.fillStyle = ['#b78556', '#bf8f5e', '#d0a473', '#bb8757', '#c59a67'][Math.floor(random() * 5)];
    ctx.fillRect(x, 0, boardWidth + 1, 1024);
    ctx.fillStyle = '#56352055';
    ctx.fillRect(x, 0, 1, 1024);
    for (let joint = random() * 140; joint < 1024; joint += 80 + random() * 100) {
      ctx.fillRect(x, joint, boardWidth, 0.8);
    }
    for (let grain = 0; grain < 12; grain++) {
      ctx.strokeStyle = random() < 0.5 ? '#4e301218' : '#ffe1a829';
      const gx = x + random() * boardWidth;
      const gy = random() * 1024;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.bezierCurveTo(gx + 2, gy + 20, gx - 1, gy + 40, gx, gy + 65 + random() * 100);
      ctx.stroke();
    }
  }
  texture.update();
  texture.wAng = Math.PI / 2;
  texture.anisotropicFilteringLevel = 8;
  return texture;
}

export async function createAlley(canvas, onResult, onReturn, onSweepFinished) {
  const engine = new Engine(canvas, true, { stencil: false }, true);
  engine.setHardwareScalingLevel(Math.max(0.75, engine.getHardwareScalingLevel()));
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.042, 0.052, 0.043, 1);
  scene.ambientColor = hex('#8b8d7c');
  const camera = new FreeCamera('bowler', new Vector3(0, 2.7, -4.25), scene);
  camera.minZ = 0.1;
  camera.maxZ = 65;

  function material(name, diffuse, emissive = '#000000', specular = '#1d1d18') {
    const mat = new StandardMaterial(name, scene);
    mat.diffuseColor = hex(diffuse);
    mat.emissiveColor = hex(emissive);
    mat.specularColor = hex(specular);
    return mat;
  }

  function box(name, x, y, z, width, height, depth, mat) {
    const mesh = CreateBox(name, { width, height, depth }, scene);
    mesh.position.set(x, y, z);
    mesh.material = mat;
    return mesh;
  }

  const light = new HemisphericLight('house lights', new Vector3(-0.25, 1, -0.2), scene);
  light.diffuse = hex('#fff1d7');
  light.groundColor = hex('#555c4b');
  light.intensity = 0.74;
  for (const [index, z] of [1, 9, 18.8].entries()) {
    const bulb = new PointLight('lane light ' + index, new Vector3(-0.8, index === 2 ? 2.5 : 3.6, z), scene);
    bulb.diffuse = hex(index === 2 ? '#fff3d6' : '#ffcd97');
    bulb.specular = hex('#ffe8b3');
    bulb.range = index === 2 ? 12 : 14;
    bulb.intensity = index === 2 ? 0.49 : 0.37;
  }

  const single = new TransformNode('single alley', scene);
  single.scaling.z = LANE_TRAVEL_SCALE;
  single.position.z = singleAlleyZ(0);
  const stage = new TransformNode('playing surface', scene);

  const maple = material('maple', '#c5a283', '#1e0f07', '#645147');
  maple.diffuseTexture = woodTexture(scene);
  maple.specularPower = 36;
  const rubber = material('gutter rubber', '#202821', '#080b08');
  const edging = material('lane edge', '#534034', '#100907');
  const walnut = material('walnut trim', '#362819', '#120c06');
  const wall = material('green paneling', '#25382c', '#0c170e');
  const brass = material('brass', '#9f7950', '#271609', '#61472a');
  const strip = material('warm light', '#fff8dd', '#ffe3af');
  const greenStrip = material('green light', '#d6f588', '#7d9946');
  const mark = material('lane markings', '#5c3823', '#100905');
  const darkness = material('pinsetter interior', '#121713', '#040604');
  const plastic = material('black pinsetter plastic', '#171819', '#060708', '#555859');
  plastic.specularPower = 27;
  const brightIndicator = material('bright red ball lamp', '#ffffff', '#ff3b30');
  const dimIndicator = material('dim red ball lamp', '#ffffff', '#8b2928');
  brightIndicator.disableLighting = true;
  dimIndicator.disableLighting = true;

  box('floor', 0, -0.57, 6.05, 20, 0.35, 28.1, rubber);
  box('lane', 0, -0.10, (PIT_ENTRY - 2.2) / 2, 3.44, 0.20, PIT_ENTRY + 2.2, maple);
  box('pit carpet', 0, -PIT_DEPTH - 0.10, (PIT_ENTRY + PIT_BACK) / 2, 4.8, 0.2, PIT_BACK - PIT_ENTRY, darkness);
  box('approach', 0, -0.11, -3.4, 4.52, 0.205, 2.40, maple);
  box('foul line', 0, 0.007, 0.98, 3.44, 0.009, 0.035, mark);
  box('rear wall', 0, 3.6, PIT_BACK + 0.6, 18, 8, 0.30, wall);
  box('pit backstop', 0, 0.85, PIT_BACK, 4.92, 4.55, 0.18, darkness);
  const cabinetBack = 20.92;
  const coverDepth = cabinetBack - SINGLE_COVER_FRONT;
  const coverCenter = SINGLE_COVER_FRONT + coverDepth / 2;
  const fasciaDepth = SINGLE_FASCIA_BACK - SINGLE_FASCIA_FRONT;
  const fasciaBottom = 1.22;
  const fasciaHeight = 1.64;
  const lipHeight = 0.10;
  box('After Hours pinsetter fascia',
    0, fasciaBottom + fasciaHeight / 2, SINGLE_FASCIA_FRONT + fasciaDepth / 2,
    5.15, fasciaHeight, fasciaDepth, wall);
  box('pinsetter upper cover', 0, 2.83, coverCenter, 5.15, 0.16, coverDepth, darkness);
  box('pinsetter lip', 0, fasciaBottom - lipHeight / 2, SINGLE_FASCIA_FRONT + 0.09, 5.22, lipHeight, 0.22, brass);
  box('pinsetter mouth light', 0, 1.164, SINGLE_FASCIA_FRONT + 0.26, 4.85, 0.025, 0.05, strip);
  for (const side of [-1, 1]) {
    box('pinsetter side cover', side * 2.55, 1.59, coverCenter, 0.17, 2.31, coverDepth, darkness);
  }
  box('ceiling', 0, 6.0, 8, 20, 0.20, 34, darkness);

  for (const side of [-1, 1]) {
    box('gutter', side * 2.06, -0.41, 8.95, 0.68, 0.12, 22.3, rubber);
    box('gutter edge', side * 1.745, -0.09, 9.75, 0.06, 0.12, 21.60, edging);
    box('outer rail', side * 2.49, -0.08, 9.75, 0.18, 0.25, 22, walnut);
    box('rail cap', side * 2.49, 0.057, 9.75, 0.16, 0.024, 22, brass);
    box('side deck', side * 3.82, -0.20, 8.6, 2.52, 0.27, 27, walnut);
    box('side wall', side * 5.2, 2.92, 8.0, 0.22, 6.0, 32, wall);
    box('side light', side * 5.04, 1.30, 8.0, 0.055, 0.043, 30, greenStrip);
    box('side wainscot', side * 5.06, 0.48, 8.0, 0.21, 0.96, 32, walnut);
    box('back panel', side * 3.48, 1.58, 21.56, 1.07, 3.3, 0.26, walnut);
    for (let z = -2; z <= 20; z += 2.2) {
      box('wall rib', side * 5.03, 3.71, z, 0.17, 4.76, 0.09, walnut);
    }
  }

  const returnX = -2.95;
  const returnZ = 0.1;
  box('ball return housing', returnX, 0.01, 0.50, 0.83, 0.55, 2.15, wall);
  box('ball return bed', returnX, 0.32, 0.41, 0.72, 0.08, 1.96, rubber);
  for (const side of [-1, 1]) {
    box('ball return rack rail', returnX + side * 0.32, 0.36, 0.39, 0.09, 0.13, 1.95, brass);
  }
  box('ball return hood', returnX, 0.61, 1.38, 0.79, 0.27, 0.41, walnut);

  for (const z of [2.4, 7.6, 12.8, 17.5]) {
    box('light mount', 0, 4.77, z, 3.1, 0.17, 0.22, walnut);
    box('light panel', 0, 4.67, z, 2.9, 0.04, 0.10, strip);
    box('cross beam', 0, 5.18, z, 10.2, 0.32, 0.33, walnut);
  }

  for (let i = -3; i <= 3; i++) {
    const arrow = CreateDisc('aiming arrow', { radius: 0.061, tessellation: 3 }, scene);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(i * 0.35, 0.009, 5.35 - Math.abs(i) * 0.25);
    arrow.material = mark;
  }

  const sign = new DynamicTexture('house sign', { width: 1024, height: 256 }, scene, true);
  const signContext = sign.getContext();
  signContext.fillStyle = '#19271e';
  signContext.fillRect(0, 0, 1024, 256);
  signContext.strokeStyle = '#647b55';
  signContext.lineWidth = 4;
  signContext.strokeRect(21, 20, 982, 216);
  signContext.textAlign = 'center';
  signContext.fillStyle = '#cadba5';
  signContext.font = 'bold 89px sans-serif';
  signContext.fillText('AFTER HOURS', 512, 135);
  signContext.font = '28px monospace';
  signContext.fillText('B O W L I N G   C L U B', 512, 194);
  sign.update();
  const signMat = material('sign', '#000000');
  signMat.emissiveTexture = sign;
  const signFace = CreatePlane('house sign', { width: 4.15, height: 1.04 }, scene);
  signFace.position.set(0, 2.04, SINGLE_FASCIA_FRONT - 0.01);
  signFace.material = signMat;

  for (const mesh of scene.meshes) mesh.parent = single;

  const sweep = new TransformNode('pinsetter sweep arm', scene);
  const bar = box('sweep bar', 0, 0, 0, 3.45, 0.18, 0.13, wall);
  const band = box('sweep bar stripe', 0, 0.005, -0.068, 3.43, 0.038, 0.015, brass);
  bar.parent = sweep;
  band.parent = sweep;
  const sweepSupports = [-1, 1].map((side) => {
    const arm = box('sweep support', side * 1.65, 0.5, 0, 0.08, 1, 0.12, brass);
    arm.parent = sweep;
    return arm;
  });
  sweep.parent = stage;
  sweep.setEnabled(false);

  const pickup = new TransformNode('pinsetter pickup', scene);
  pickup.parent = stage;
  const pickupTable = box('pickup table', 0, 0.06, 0, 2.14, 0.12, 1.92, darkness);
  const pickupEdge = box('pickup bar edge', 0, 0.039, -0.969, 2.15, 0.036, 0.027, brass);
  pickupTable.parent = pickup;
  pickupEdge.parent = pickup;
  const pickupRails = [-1, 1].map((side) => {
    const rail = box('pickup rail', side * 0.98, 0.46, 0.15, 0.074, 0.82, 0.075, brass);
    rail.parent = pickup;
    return rail;
  });
  pickup.setEnabled(false);

  let original;
  try {
    original = await loadOriginalModels(scene);
  } catch (error) {
    engine.dispose();
    throw error;
  }

  const originalStage = new TransformNode('bowling hall', scene);
  original.alley.parent = originalStage;
  const sourceLampNames = ['Left top Light', 'left bottom light', 'right top light', 'right bottom light'];
  const sourceLamps = sourceLampNames.map((name) => {
    const node = original.alley.getDescendants(false, (child) => child.name === name)[0];
    return node ? [node, ...node.getChildMeshes()].filter((child) => child.getTotalVertices?.() > 0) : [];
  });
  for (const lamp of sourceLamps.flat()) lamp.material = dimIndicator;
  const activeIndicators = sourceLamps.slice(0, 2);

  function setBallIndicators(ballNumber) {
    for (const [i, lit] of ballIndicators(ballNumber).entries()) {
      for (const lamp of activeIndicators[i]) lamp.material = lit ? brightIndicator : dimIndicator;
    }
  }

  const pairWidth = ORIGINAL_LANE_SPACING * 2;
  for (const pair of [-1, 1]) {
    const center = pair * pairWidth;
    const neighbor = original.alley.clone('lane pair ' + pair, originalStage);
    neighbor.position.x = center;
    for (const [i, { x, z }] of RACK.entries()) {
      const parkedPin = new TransformNode('neighbor pin ' + pair + '/' + i, scene);
      parkedPin.parent = originalStage;
      parkedPin.position.set(center + originalLaneX(x), PIN_CENTER * 0.45, ORIGINAL_HEAD_PIN + (z - PIN_Z) * 0.497);
      parkedPin.scaling.setAll(0.45);
      parkedPin.freezeWorldMatrix();
      original.pin.clone('decorative pin', parkedPin);
    }
  }

  const roomCenter = ORIGINAL_LANE_SPACING / 2;
  const hallWidth = ORIGINAL_LANE_SPACING * 6;
  const hallFloor = material('bowling hall floor', '#302b27', '#130e09');
  const acoustic = material('acoustic paneling', '#343b35', '#0b120c');
  const ceiling = material('bowling hall ceiling', '#202320', '#10120f');
  const hallBox = (...args) => { box(...args).parent = originalStage; };
  const originalCabinetBack = 19.52;
  const originalCabinetDepth = originalCabinetBack - ORIGINAL_FASCIA_BACK;
  const originalCabinetCenter = ORIGINAL_FASCIA_BACK + originalCabinetDepth / 2;
  for (const pair of [-1, 0, 1]) {
    const center = roomCenter + pair * pairWidth;
    hallBox('artwork housing roof', center, 1.825, originalCabinetCenter, 3.40, 0.12, originalCabinetDepth, plastic);
    for (const side of [-1, 1]) {
      hallBox('artwork housing side', center + side * 1.67, 1.16, originalCabinetCenter, 0.072, 1.34, originalCabinetDepth, plastic);
    }
  }
  hallBox('pin pit', roomCenter, -0.49, 20.10, hallWidth, 0.18, 1.74, darkness);
  hallBox('approach underfloor', roomCenter, -0.31, 5.54, hallWidth + 1.8, 0.18, 27.38, hallFloor);
  hallBox('acoustic back wall', roomCenter, 1.8, 21.54, hallWidth + 1.8, 4.22, 0.18, acoustic);
  hallBox('hall ceiling', roomCenter, 3.80, 7.65, hallWidth + 1.8, 0.20, 28.15, ceiling);
  hallBox('back wall light strip', roomCenter, 2.09, 21.37, hallWidth + 1.3, 0.026, 0.035, strip);
  for (let i = -18; i <= 18; i++) {
    hallBox('back wall timber rib', roomCenter + i * 0.34, 2.9, 21.38, 0.062, 1.6, 0.11, walnut);
  }
  for (const side of [-1, 1]) {
    const wallX = roomCenter + side * (hallWidth / 2 + 0.78);
    hallBox('acoustic side wall', wallX, 1.80, 7.65, 0.16, 4.22, 28.15, acoustic);
    hallBox('side wall walnut rail', wallX - side * 0.09, 0.66, 7.65, 0.10, 0.20, 28.15, walnut);
    for (let z = -5; z < 21; z += 2.15) {
      hallBox('side wall timber rib', wallX - side * 0.10, 2.07, z, 0.10, 3.34, 0.12, walnut);
    }
  }
  for (const z of [0.2, 5.9, 11.5, 16.8]) {
    hallBox('ceiling beam', roomCenter, 3.58, z, hallWidth + 1.8, 0.22, 0.22, walnut);
    for (const center of [-pairWidth, 0, pairWidth]) {
      hallBox('ceiling light', center + roomCenter, 3.453, z, 2.78, 0.045, 0.14, strip);
    }
  }

  const shadeTex = new DynamicTexture('contact shadow', 64, scene, true);
  const shadeContext = shadeTex.getContext();
  const gradient = shadeContext.createRadialGradient(32, 32, 1, 32, 32, 31);
  gradient.addColorStop(0, '#120d07a1');
  gradient.addColorStop(1, '#120d0700');
  shadeContext.fillStyle = gradient;
  shadeContext.fillRect(0, 0, 64, 64);
  shadeTex.hasAlpha = true;
  shadeTex.update();
  const shadowMat = material('contact shadow', '#ffffff');
  shadowMat.diffuseTexture = shadeTex;
  shadowMat.useAlphaFromDiffuseTexture = true;
  shadowMat.disableLighting = true;

  function shadow(name, radius) {
    const mesh = CreateDisc(name, { radius, tessellation: 24 }, scene);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = 0.012;
    mesh.material = shadowMat;
    mesh.parent = stage;
    return mesh;
  }

  const pins = RACK.map((_, i) => {
    const mesh = new TransformNode('pin ' + (i + 1), scene);
    mesh.parent = stage;
    mesh.rotationQuaternion = Quaternion.Identity();
    original.pin.clone('pin model ' + (i + 1), mesh);
    const spot = shadow('pin shadow', 0.24);
    return { mesh, spot };
  });
  original.pin.setEnabled(false);

  const ball = new TransformNode('bowling ball', scene);
  ball.parent = stage;
  ball.rotationQuaternion = Quaternion.Identity();
  original.ball.parent = ball;
  const ballShade = shadow('ball shadow', 0.43);

  const guideTexture = new DynamicTexture('guide marker', { width: 32, height: 96 }, scene, true);
  const guideContext = guideTexture.getContext();
  guideContext.fillStyle = '#14282d';
  guideContext.beginPath();
  guideContext.roundRect(1, 1, 30, 94, 8);
  guideContext.fill();
  guideContext.fillStyle = '#87f4ff';
  guideContext.beginPath();
  guideContext.roundRect(7, 7, 18, 82, 5);
  guideContext.fill();
  guideTexture.hasAlpha = true;
  guideTexture.update();

  const guideMat = material('aim guide', '#ffffff', '#ffffff');
  guideMat.diffuseTexture = guideTexture;
  guideMat.useAlphaFromDiffuseTexture = true;
  guideMat.disableLighting = true;
  const guide = Array.from({ length: MAX_GUIDE_DOTS }, () => {
    const mesh = CreatePlane('guide marker', { width: 0.14, height: 0.37 }, scene);
    mesh.rotation.x = Math.PI / 2;
    mesh.material = guideMat;
    mesh.parent = stage;
    return mesh;
  });

  const physics = createPhysics();
  const target = new Vector3();
  const playerView = new Vector3();
  const rollView = new Vector3();
  const returnView = new Vector3();
  const returnTarget = new Vector3();
  const returnTray = new Vector3();
  const returnMouth = new Vector3();
  const cameraGoal = new Vector3();
  let shotAfterReturn = true;
  let rolling = false;
  let ready = true;
  let sweepTime = null;
  let active = false;
  let isOriginal = false;
  let standingAfterRoll = [];
  let machineCycle = 'idle';
  const observer = new ResizeObserver(() => engine.resize());
  observer.observe(canvas);

  // Match the Unity lane's foul line, headpin, and pin spacing.
  function renderZ(z) {
    if (!isOriginal) return singleAlleyZ(z);
    if (z > PIN_Z) return ORIGINAL_HEAD_PIN + (z - PIN_Z) * 0.497;
    return ORIGINAL_BALL_START + (z - START_Z) * LANE_TRAVEL_SCALE;
  }

  function place(mesh, x, y, z) {
    mesh.position.set(
      isOriginal ? originalLaneX(x) : x,
      y * (isOriginal ? 0.45 : 1),
      renderZ(z),
    );
  }

  function sync(mesh, body) {
    place(mesh, body.position.x, body.position.y, body.position.z);
    mesh.rotationQuaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
  }

  function placeBall(x, y, z) {
    place(ball, x, y, z);
    if (isOriginal) {
      const heightScale = Math.abs(x) >= LANE_EDGE && z < PIT_ENTRY
        ? ORIGINAL_GUTTER_DEPTH / GUTTER_DEPTH
        : 0.45;
      ball.position.y = (y - BALL_RADIUS) * heightScale + BALL_RADIUS * ORIGINAL_BALL_SCALE;
    }
  }

  function setAim(shot, showGuide) {
    if (!ready) return;
    placeBall(shot.position, BALL_RADIUS, START_Z);
    place(ballShade, shot.position, 0.012, START_Z);
    const { count, spacing } = aimGuideLayout(shot.power);
    const guideScale = isOriginal ? 0.62 : 1;
    const gutterDepth = isOriginal ? ORIGINAL_GUTTER_DEPTH / 0.45 : GUTTER_DEPTH;
    let gutterSide = 0;
    let gutterEntry = 0;
    let previousLine = shot.position;
    let previousZ = START_Z;
    let previousX = shot.position;
    for (const [i, marker] of guide.entries()) {
      const visible = showGuide && i < count;
      marker.setEnabled(visible);
      if (!visible) continue;
      const z = i === count - 1 ? GUIDE_END : GUIDE_START + i * spacing;
      const line = aimPoint(z, shot);
      if (!gutterSide && Math.abs(line) >= LANE_EDGE) {
        gutterSide = Math.sign(line);
        const crossing = (LANE_EDGE - gutterSide * previousLine) / (gutterSide * (line - previousLine));
        gutterEntry = previousZ + crossing * (z - previousZ);
      }

      const intoGutter = smoothStep(progress(z, gutterEntry, gutterEntry + 1.65));
      const x = gutterSide ? gutterSide * (LANE_EDGE + intoGutter * (GUTTER_X - LANE_EDGE)) : line;
      const depth = gutterSide ? 0.85 * gutterDepth * intoGutter : 0;
      const worldX = isOriginal ? originalLaneX(x) : x;
      const previousWorldX = isOriginal ? originalLaneX(previousX) : previousX;
      const taper = aimGuideTaper(z);
      marker.scaling.set(guideScale * taper, guideScale * (0.52 + 0.48 * taper), 1);
      place(marker, x, 0.061 - depth, z);
      marker.rotation.y = Math.atan2(worldX - previousWorldX, (z - previousZ) * LANE_TRAVEL_SCALE);
      previousLine = line;
      previousZ = z;
      previousX = x;
    }
  }

  function rack(standing, ballNumber) {
    rolling = false;
    ready = true;
    sweepTime = null;
    sweep.setEnabled(false);
    pickup.setEnabled(false);
    setBallIndicators(ballNumber);
    physics.reset(standing);
    for (const [i, { mesh, spot }] of pins.entries()) {
      mesh.setEnabled(standing[i]);
      spot.setEnabled(standing[i]);
      spot.visibility = 1;
      if (standing[i]) {
        sync(mesh, physics.pins[i]);
        place(spot, RACK[i].x, 0.012, RACK[i].z);
      }
    }
    ball.rotationQuaternion.copyFromFloats(0, 0, 0, 1);
    ball.setEnabled(true);
    ballShade.setEnabled(true);
  }

  function roll(shot) {
    ready = false;
    rolling = true;
    for (const dot of guide) dot.setEnabled(false);
    physics.launch({ ...shot, power: alleyLaunchPower(shot.power, isOriginal) });
  }

  function finish() {
    ready = false;
    setBallIndicators(0);
    ball.setEnabled(false);
    ballShade.setEnabled(false);
    for (const dot of guide) dot.setEnabled(false);
  }

  function pause() {
    active = false;
    rolling = false;
    sweepTime = null;
  }

  function selectAlley(name) {
    isOriginal = name === 'original';
    single.setEnabled(!isOriginal);
    originalStage.setEnabled(isOriginal);
    light.intensity = isOriginal ? 1.12 : 0.74;
    light.diffuse = hex(isOriginal ? '#eef3ff' : '#fff1d7');
    const scale = isOriginal ? 0.45 : 1;
    for (const { mesh, spot } of pins) {
      mesh.scaling.setAll(scale);
      spot.scaling.setAll(scale);
    }
    ball.scaling.setAll(isOriginal ? ORIGINAL_BALL_SCALE : 1);
    ballShade.scaling.setAll(scale);
    sweep.scaling.setAll(scale);
    pickup.scaling.setAll(scale);
    bar.material = isOriginal ? plastic : wall;
    band.setEnabled(!isOriginal);
    for (const support of sweepSupports) support.material = isOriginal ? plastic : brass;
    pickupTable.material = isOriginal ? plastic : darkness;
    pickupEdge.setEnabled(!isOriginal);
    for (const rail of pickupRails) rail.material = isOriginal ? plastic : brass;
    if (isOriginal) {
      playerView.set(0, 0.90, -1.83);
      rollView.set(0, 0.72, 14.3);
      returnView.set(0.32, 1.27, -4.48);
      returnTarget.set(0.77, 0.24, 3.4);
      returnMouth.set(0.9144, 0.57, -2.10);
      returnTray.set(0.9144, 0.49, -2.79);
    } else {
      playerView.set(0, 2.08, singleAlleyZ(-3.72));
      rollView.set(0, 2.04, singleAlleyZ(8.95));
      returnView.set(-1.02, 2.63, singleAlleyZ(-4.85));
      returnTarget.set(-1.38, 0.56, singleAlleyZ(4.45));
      returnMouth.set(returnX, 0.66, singleAlleyZ(1.12));
      returnTray.set(returnX, 0.36 + BALL_RADIUS, singleAlleyZ(returnZ));
    }
    camera.position.copyFrom(playerView);
    active = true;
    engine.resize();
  }

  engine.runRenderLoop(() => {
    if (!active) return;
    const dt = Math.min(engine.getDeltaTime() / 1000, 0.16);
    if (rolling) {
      const result = physics.advance(dt);
      const { position, quaternion } = physics.ball;
      placeBall(position.x, position.y, position.z);
      ball.rotationQuaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
      ballShade.position.x = ball.position.x;
      ballShade.position.z = ball.position.z;
      ballShade.setEnabled(physics.ball.position.z < PIT_ENTRY && physics.ball.position.y > 0.18);
      ball.setEnabled(physics.ball.position.y > -0.82);
      for (const [i, { mesh, spot }] of pins.entries()) {
        if (!mesh.isEnabled()) continue;
        sync(mesh, physics.pins[i]);
        spot.position.x = mesh.position.x;
        spot.position.z = mesh.position.z;
        spot.setEnabled(physics.pins[i].position.y > 0.08 && physics.pins[i].position.z < PIT_ENTRY && Math.abs(physics.pins[i].position.x) < 1.75);
      }
      if (result) {
        rolling = false;
        sweepTime = 0;
        const knockedDown = pins.some(({ mesh }, i) => mesh.isEnabled() && !result[i]);
        const nextTurn = onResult(result);
        machineCycle = pinsetterCycle(nextTurn, result, knockedDown);
        standingAfterRoll = result;
        shotAfterReturn = nextTurn !== null;
      }
    }

    if (sweepTime !== null) {
      const previousSweepTime = sweepTime;
      sweepTime += dt;
      if (machineCycle !== 'idle') {
        const pickupNeeded = machineCycle === 'lift-and-sweep';
        const lower = smoothStep(progress(sweepTime, 0.34, 0.60)) * (1 - smoothStep(progress(sweepTime, 1.05, 1.35)));
        const travel = smoothStep(progress(sweepTime, 0.60, 1.05));
        const lift = pickupNeeded ? 0.55 * smoothStep(progress(sweepTime, 0.23, 0.55))
          * (1 - smoothStep(progress(sweepTime, 1.06, 1.33))) : 0;
        const sweepStart = isOriginal
          ? PIN_Z + (ORIGINAL_SWEEP_START - ORIGINAL_HEAD_PIN) / LANE_TRAVEL_SCALE
          : SINGLE_SWEEP_START;
        const sweepZ = sweepStart + travel * (PIT_ENTRY + 0.28 - sweepStart);
        const sweepFace = sweepZ + 0.11;
        const sweepHeight = 2.18 - lower * 1.91;
        const trackHeight = isOriginal ? 3.68 : 2.69;
        const supportLength = trackHeight - sweepHeight - 0.06;
        for (const support of sweepSupports) {
          support.scaling.y = supportLength;
          support.position.y = 0.06 + supportLength / 2;
        }
        place(sweep, 0, sweepHeight, sweepZ);
        sweep.setEnabled(lower > 0);
        if (pickupNeeded) {
          const reach = (1 - smoothStep(progress(sweepTime, 0, 0.23))
            + smoothStep(progress(sweepTime, 1.33, 1.55))) * 0.70;
          place(pickup, 0, 0.84 + reach + lift, PIN_Z + 0.67);
          pickup.setEnabled(sweepTime < 1.55);
        }
        for (const [i, { mesh, spot }] of pins.entries()) {
          if (!mesh.isEnabled()) continue;
          const pin = physics.pins[i];
          const scaleY = isOriginal ? 0.45 : 1;
          if (pickupNeeded && standingAfterRoll[i]) {
            mesh.position.y = (pin.position.y + lift) * scaleY;
            spot.visibility = 1 - lift;
          } else if (travel > 0 && Math.abs(pin.position.x) < LANE_EDGE && sweepFace >= pin.position.z) {
            mesh.position.z = Math.max(mesh.position.z, renderZ(sweepFace));
            if (standingAfterRoll[i]) {
              const tip = progress(sweepFace, pin.position.z, pin.position.z + 0.43) * Math.PI / 2;
              Quaternion.RotationAxisToRef(Vector3.Right(), tip, mesh.rotationQuaternion);
              mesh.position.y = (0.14 + Math.cos(tip) * (pin.position.y - 0.14)) * scaleY;
            }
            const fall = Math.max(0, (sweepFace - PIT_ENTRY) * 1.8);
            if (fall > 0) mesh.position.y = Math.min(mesh.position.y, (0.23 - fall) * scaleY);
            spot.position.z = mesh.position.z;
            if (fall > 0.2) spot.setEnabled(false);
          }
        }
      }
      if (sweepTime >= RETURN_START) {
        if (previousSweepTime < RETURN_START) onReturn();
        if (sweepTime < PLAYER_APPROACH + 0.20) {
          const rise = smoothStep(progress(sweepTime, RETURN_START, RETURN_START + 0.34));
          const trayTravel = smoothStep(progress(sweepTime, RETURN_START + 0.27, PLAYER_APPROACH - 0.23));
          Vector3.LerpToRef(returnMouth, returnTray, trayTravel, ball.position);
          ball.position.y -= (1 - rise) * (isOriginal ? 0.36 : 0.70);
          Quaternion.RotationAxisToRef(Vector3.Right(), -trayTravel * 4.3, ball.rotationQuaternion);
          ball.setEnabled(true);
        } else if (shotAfterReturn) {
          placeBall(0, BALL_RADIUS, START_Z);
          ball.rotationQuaternion.copyFromFloats(0, 0, 0, 1);
        } else {
          ball.setEnabled(false);
        }
      }
      if (sweepTime >= RETURN_END) {
        sweepTime = null;
        sweep.setEnabled(false);
        pickup.setEnabled(false);
        onSweepFinished();
      }
    }

    let downLane = rolling ? progress(physics.ball.position.z, 2.2, 17.4) : 0;
    let atReturn = 0;
    if (sweepTime !== null) {
      const pullBack = smoothStep(progress(sweepTime, 0.53, 1.40));
      const approach = smoothStep(progress(sweepTime, PLAYER_APPROACH, RETURN_END - 0.10));
      downLane = 1 - pullBack;
      atReturn = pullBack * (1 - approach);
    }

    Vector3.LerpToRef(playerView, rollView, downLane, cameraGoal);
    Vector3.LerpToRef(cameraGoal, returnView, atReturn, cameraGoal);
    Vector3.LerpToRef(camera.position, cameraGoal, Math.min(1, dt * 9), camera.position);
    const narrow = canvas.clientWidth / canvas.clientHeight < 1.17;
    camera.fov = (narrow ? 0.92 : 0.77) + 0.10 * atReturn;
    const lookZ = isOriginal ? 5.1 + downLane * 13.9 : singleAlleyZ(7.1 + downLane * 11.9);
    target.set(0, (isOriginal ? 0.09 : 0.58) + downLane * 0.16, lookZ);
    Vector3.LerpToRef(target, returnTarget, atReturn, target);
    camera.setTarget(target);
    scene.render();
  });

  return { rack, roll, finish, setAim, selectAlley, pause };
}
