export function createGame() {
  return Array.from({ length: 10 }, () => []);
}

export function getTurn(game) {
  for (const [frame, rolls] of game.entries()) {
    const [first, second, third] = rolls;

    if (first === undefined) return { frame, ball: 1, freshRack: true };
    if (second === undefined && (first !== 10 || frame === 9)) {
      return { frame, ball: 2, freshRack: first === 10 };
    }

    if (frame === 9 && third === undefined && first + second >= 10) {
      return { frame, ball: 3, freshRack: second === 10 || first !== 10 };
    }
  }
  return null;
}

export function getFrameMarks(rolls, frame) {
  return rolls.map((pins, ball) => {
    const previous = rolls[ball - 1];
    const sameRack = ball === 1 ? previous < 10 : ball === 2 && rolls[0] === 10 && previous < 10;
    if (sameRack && previous + pins === 10) return '/';
    if (pins === 10) return 'X';
    return pins === 0 ? '–' : String(pins);
  }).slice(0, frame === 9 ? 3 : 2);
}

export function getScores(game) {
  let total = 0;
  return game.map((rolls, frame) => {
    const [first, second, third] = rolls;
    if (frame === 9) {
      if (second === undefined || (first + second >= 10 && third === undefined)) return null;
      total += first + second + (third ?? 0);
      return total;
    }

    const nextRolls = game.slice(frame + 1).flat();
    if (first === 10) {
      if (nextRolls.length < 2) return null;
      total += 10 + nextRolls[0] + nextRolls[1];
    } else {
      if (second === undefined) return null;
      if (first + second === 10) {
        if (!nextRolls.length) return null;
        total += 10 + nextRolls[0];
      } else {
        total += first + second;
      }
    }
    return total;
  });
}
