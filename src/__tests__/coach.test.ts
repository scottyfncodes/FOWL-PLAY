import { describe, expect, it } from 'vitest';
import { COACH_STEPS, coachNumber, coachStep, coachText } from '../farm/coach';

describe('the first stage coach', () => {
  it('asks for a walk, then a jump, and never goes back', () => {
    expect([coachStep(false), coachStep(true)]).toEqual(['walk', 'jump']);
    expect(coachNumber('jump')).toBe(COACH_STEPS);
  });
  it('names the control the player is holding', () => {
    expect(coachText('jump', true)).toContain('Space');
    expect(coachText('jump', false)).toContain('JUMP');
    expect(coachText('walk', false)).toContain('thumb');
  });
});
