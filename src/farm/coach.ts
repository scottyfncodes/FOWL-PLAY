/**
 * The first outing teaches the three things every problem needs: walk, jump,
 * peck. The step is worked out from what the chicken is doing right now, so
 * falling off the crate simply asks for the jump again.
 */
export type CoachStep = 'walk' | 'jump' | 'turn' | 'peck';

export interface CoachInput {
  /** How far right of where it started the chicken has got, in world px. */
  walked: number;
  /** Something within reach can be pecked. */
  canPeck: boolean;
  /** Up on the crate beside the sack, whichever way it is facing. */
  onCrate: boolean;
}

/** Past this, the player has found the walk control. */
export const COACH_WALK_PX = 50;

export function coachStep(input: CoachInput, walkedOnce: boolean): CoachStep {
  if (!walkedOnce && input.walked < COACH_WALK_PX) return 'walk';
  return input.canPeck ? 'peck' : input.onCrate ? 'turn' : 'jump';
}

export const COACH_STEPS = 3;
/** Turning round belongs to the peck: the chicken is up there, it only has to face the sack. */
export const coachNumber = (step: CoachStep) => (step === 'walk' ? 1 : step === 'jump' ? 2 : 3);

export function coachText(step: CoachStep, keys: boolean): string {
  switch (step) {
    case 'walk':
      return keys ? 'Hold → or D to walk right.' : 'Put your thumb on the left and slide right to walk.';
    case 'jump':
      return keys ? 'Press Space to jump up onto the crate. Hold it to flap higher.' : 'Tap JUMP to hop up onto the crate. Hold it to flap higher.';
    case 'turn':
      return 'You are up. Now face the sack.';
    case 'peck':
      return keys ? 'Press E to peck. Keep pecking.' : 'Tap PECK. Keep pecking.';
  }
}
