export const ORIGINAL_FASCIA_BACK = 18.107;
export const ORIGINAL_SWEEP_START = 18.17;
export const SINGLE_FASCIA_FRONT = 17.30;
export const SINGLE_FASCIA_BACK = SINGLE_FASCIA_FRONT + 0.20;
export const SINGLE_COVER_FRONT = SINGLE_FASCIA_BACK + 0.02;
export const SINGLE_SWEEP_START = 17.77;

export function pinsetterCycle(nextTurn, standing, knockedDown) {
  if (nextTurn?.freshRack === false) {
    if (!knockedDown) return 'idle';
    if (standing.some(Boolean)) return 'lift-and-sweep';
  }
  return 'sweep';
}

export function ballIndicators(ball) {
  return [ball > 0, ball > 1];
}
