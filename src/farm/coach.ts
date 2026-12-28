/** The first stage teaches the two controls there are: walk, then jump. */
export type CoachStep = 'walk' | 'jump';

/** Past this many world px, the player has found the walk control. */
export const COACH_WALK_PX = 50;

export const coachStep = (walked: boolean): CoachStep => (walked ? 'jump' : 'walk');

export const COACH_STEPS = 2;
export const coachNumber = (step: CoachStep) => (step === 'walk' ? 1 : 2);

export function coachText(step: CoachStep, keys: boolean): string {
  if (step === 'walk') return keys ? 'Hold → or D to walk right.' : 'Put your thumb on the left and slide right to walk.';
  return keys ? 'Press Space to jump. Get to the corn.' : 'Tap JUMP to jump. Get to the corn.';
}
