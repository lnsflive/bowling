import { GUTTER_OUTER_EDGE, GUTTER_X, LANE_EDGE, PIN_Z, START_Z } from './physics.js';

export const ORIGINAL_LANE_SPACING = 1.8288;
export const ORIGINAL_HEAD_PIN = 18.289;
export const ORIGINAL_BALL_START = -0.07;
export const LANE_TRAVEL_SCALE = (ORIGINAL_HEAD_PIN - ORIGINAL_BALL_START) / (PIN_Z - START_Z);
export const GUIDE_START = 1.62;
export const GUIDE_END = 17.43;
const guideLength = GUIDE_END - GUIDE_START;
const minGuideSpacing = 0.58;
const maxGuideSpacing = 1.12;
export const MAX_GUIDE_DOTS = Math.round(guideLength / minGuideSpacing) + 1;

export function singleAlleyZ(z) {
  return START_Z + (z - START_Z) * LANE_TRAVEL_SCALE;
}

function powerLevel(power) {
  return Math.max(0, Math.min(1, (power - 0.2) / 0.8));
}

export function alleyLaunchPower(power, isOriginal) {
  const limit = isOriginal ? 0.5 : 0.75;
  return 0.2 + (limit - 0.2) * powerLevel(power);
}

export function aimGuideLayout(power) {
  const spacing = maxGuideSpacing - (maxGuideSpacing - minGuideSpacing) * powerLevel(power);
  const gaps = Math.round(guideLength / spacing);
  return { count: gaps + 1, spacing: guideLength / gaps };
}

export function aimGuideTaper(z) {
  const distance = Math.max(0, Math.min(1, (z - GUIDE_START) / (PIN_Z - GUIDE_START)));
  return 1 - 0.76 * distance ** 1.15;
}

const originalDeckHalfWidth = 0.5334;
const originalRackHalfWidth = 0.3871;
const simulationRackHalfWidth = 0.795;
const originalGutterCenters = [0.6513, 0.6563];

export function originalLaneX(x) {
  const distance = Math.abs(x);
  if (distance <= simulationRackHalfWidth) return x * originalRackHalfWidth / simulationRackHalfWidth;
  if (distance <= LANE_EDGE) {
    const t = (distance - simulationRackHalfWidth) / (LANE_EDGE - simulationRackHalfWidth);
    return Math.sign(x) * (originalRackHalfWidth + t * (originalDeckHalfWidth - originalRackHalfWidth));
  }

  const gutterCenter = originalGutterCenters[x < 0 ? 0 : 1];
  if (distance <= GUTTER_X) {
    const t = (distance - LANE_EDGE) / (GUTTER_X - LANE_EDGE);
    return Math.sign(x) * (originalDeckHalfWidth + t * (gutterCenter - originalDeckHalfWidth));
  }

  // Fallen pins can slide past the gutter center toward the divider.
  const t = Math.min(1, (distance - GUTTER_X) / (GUTTER_OUTER_EDGE - GUTTER_X));
  return Math.sign(x) * (gutterCenter + t * (0.775 - gutterCenter));
}
