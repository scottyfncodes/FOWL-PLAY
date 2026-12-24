import { describe, expect, it } from 'vitest';
import { COACH_WALK_PX, coachNumber, coachStep, coachText } from '../farm/coach';

describe('first-outing coach', () => {
  it('asks for a walk until the chicken has gone a little way right', () => {
    expect(coachStep({ walked: 0, canPeck: false, onCrate: false }, false)).toBe('walk');
    expect(coachStep({ walked: COACH_WALK_PX - 1, canPeck: false, onCrate: false }, false)).toBe('walk');
    expect(coachStep({ walked: COACH_WALK_PX, canPeck: false, onCrate: false }, false)).toBe('jump');
  });

  it('never asks for the walk again once it has been done, even after backing up', () => {
    expect(coachStep({ walked: -20, canPeck: false, onCrate: false }, true)).toBe('jump');
  });

  it('asks for a peck only while something is in reach, and the jump again after a fall', () => {
    expect(coachStep({ walked: 120, canPeck: true, onCrate: true }, true)).toBe('peck');
    expect(coachStep({ walked: 120, canPeck: false, onCrate: false }, true)).toBe('jump');
  });

  it('does not ask for a jump from a chicken already up there: it asks it to face the sack', () => {
    const step = coachStep({ walked: 140, canPeck: false, onCrate: true }, true);
    expect(step).toBe('turn');
    expect(coachNumber(step)).toBe(coachNumber('peck'));
  });

  it('has words for every step, for touch and for keys, naming the real controls', () => {
    for (const step of ['walk', 'jump', 'turn', 'peck'] as const) {
      expect(coachText(step, true).length).toBeGreaterThan(0);
      expect(coachText(step, false).length).toBeGreaterThan(0);
    }
    expect(coachText('jump', false)).toContain('JUMP');
    expect(coachText('peck', false)).toContain('PECK');
    expect(coachText('jump', true)).toContain('Space');
    expect(coachText('peck', true)).toContain('E');
  });
});
