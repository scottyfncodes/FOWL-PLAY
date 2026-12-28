import { describe, expect, it } from 'vitest';
import { OBSTACLES, openedBefore } from '../game/obstacles';
import { breed, clear, newRun } from '../game/run';
import { emptySave, parseSave } from '../game/save';

const round = (v: unknown) => parseSave(JSON.stringify(v));

describe('the save', () => {
  it('comes back exactly as it went in, eggs in the nest and all', () => {
    const run = newRun(true, 5);
    clear(run, 'breakfast', 'peck', [run.birds[0]!]);
    breed(run, run.birds[0]!, run.birds[1]!, 9);
    const save = { run, best: 14, sound: false };
    expect(round(save)).toEqual(save);
  });

  it('nothing, nonsense and other games are an empty save, never a crash', () => {
    for (const text of [null, '', '{', '[]', '7', '"x"', 'null', '{"run":{"birds":"no"}}', '{"version":9,"corn":512}']) expect(parseSave(text)).toEqual(emptySave());
  });

  it('drops birds that make no sense, and a run too small to breed', () => {
    const run = newRun(true, 5) as any;
    run.birds[0].genes.leap = ['swim', '-'];
    expect(round({ run, best: null, sound: true }).run!.birds).toHaveLength(2);
    run.birds[1].seed = 'x';
    expect(round({ run, best: 3, sound: true })).toEqual({ run: null, best: 3, sound: true });
  });

  it('keeps only the part of the course cleared in order, and refuses silly scores', () => {
    const run = newRun(true, 5) as any;
    run.cleared = [{ id: 'breakfast', method: 'peck', birds: [] }, { id: 'mill', method: 'tiny', birds: [] }];
    expect(round({ run }).run!.cleared.map((c) => c.id)).toEqual(['breakfast']);
    for (const best of [-1, 2.5, '9', null]) expect(round({ best }).best).toBeNull();
  });

  it('two copies of one bird are one bird', () => {
    const run = newRun(true, 5);
    run.birds.push(run.birds[0]!);
    expect(round({ run }).run!.birds).toHaveLength(3);
  });
});

describe('the course so far', () => {
  it('every obstacle leaves something open behind it for the next', () => {
    for (const o of OBSTACLES) expect(o.opens.length, o.id).toBeGreaterThan(0);
    expect(openedBefore(OBSTACLES[0]!)).toEqual([]);
    expect(openedBefore(OBSTACLES[2]!)).toEqual(['breakfast', 'gardenGate']);
  });
});
