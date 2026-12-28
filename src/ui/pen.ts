import type { Bird } from '../game/birds';
import { TALENTS, TALENT_NAME, forecast, halves, talentsOf, type Talent } from '../game/genes';
import { OBSTACLES, crewOf, usefulFor, wanted, wayFor, type Obstacle, type Way } from '../game/obstacles';
import { PEN_SIZE, currentObstacle, type Run } from '../game/run';
import { sfx } from '../audio/sfx';
import { birdArt } from './art';
import { h, type Child } from './dom';
import { Scene } from './scene';
import { forecastRow, token, tokenRow } from './tokens';

export interface PenActions {
  breed: (a: Bird, b: Bird) => void;
  send: (crew: Bird[], way: Way) => void;
}

const saidOf = (b: Bird) => talentsOf(b.genes).map((t) => (t.whole ? TALENT_NAME[t.talent] : `half ${TALENT_NAME[t.talent]}`)).join(', ') || 'no talents';

/** The ways past, as eggs and words: "Leap or Climb", "Strong and Swim". */
function waysLine(o: Obstacle): HTMLElement {
  const part = (talents: Talent[]): Child[] => talents.map((t) => token(t, true, true, { label: true }));
  if (crewOf(o) === 1) {
    if (o.ways.every((w) => w.team[0]!.length === 0)) return h('p', { class: 'ways' }, h('span', { class: 'join' }, 'any chicken'));
    return h('p', { class: 'ways' }, o.ways.map((w, i) => [i ? h('span', { class: 'join' }, 'or') : null, h('span', { class: 'way' }, part(w.team[0]!))]));
  }
  // Two birds: what the first one needs is the same whichever way the second goes.
  const one = (t: string) => h('span', { class: 'join' }, t);
  const seconds = o.ways.map((w) => w.team[1]!);
  return h('p', { class: 'ways' }, one('one'), h('span', { class: 'way' }, part(o.ways[0]!.team[0]!)), one('and one'), seconds.map((s, i) => [i ? one('or') : null, h('span', { class: 'way' }, part(s))]));
}

const waysSaid = (o: Obstacle) =>
  o.ways.map((w) => w.team.map((t) => t.map((x) => TALENT_NAME[x]).join(' + ')).join(' and ')).join(', or ');

/**
 * The pen: the obstacle in hand on top, the flock under it, and one panel that
 * always says what the birds you have tapped can do. Tap one to send it, tap
 * two to breed them.
 */
export function penScreen(run: Run, picked: string[], guide: boolean, act: PenActions): HTMLElement {
  const o = currentObstacle(run)!;
  const next = OBSTACLES[run.cleared.length + 1];
  const want = wanted(o);
  const scene = new Scene(o);
  const alone = crewOf(o) === 1;
  // The very first pairing: the two birds that share a half are pointed out.
  const pair = guide ? run.birds.filter((b) => [...want].some((t) => run.birds.filter((x) => halves(x.genes, t)).length > 1 && halves(b.genes, t))).slice(0, 2) : [];

  const cells = run.birds.map((b) =>
    h(
      'button',
      { class: 'bird', type: 'button', dataset: { id: b.id }, 'aria-label': `${b.name}: ${saidOf(b)}`, onclick: () => tap(b) },
      birdArt(b),
      tokenRow(b.genes, want),
    ),
  );
  const panel = h('div', { class: 'panel', role: 'status', 'aria-live': 'polite' });
  const buttons = h('div', { class: 'go' });
  const chosen = () => picked.map((id) => run.birds.find((b) => b.id === id)).filter((b): b is Bird => !!b);

  function tap(b: Bird) {
    const at = picked.indexOf(b.id);
    if (at >= 0) picked.splice(at, 1);
    else if (picked.length < 2) picked.push(b.id);
    else picked[1] = b.id;
    sfx.tap();
    update();
  }

  const sendBtn = (crew: Bird[], way: Way, primary: boolean) =>
    h('button', { class: `btn big ${primary ? 'primary' : ''}`, type: 'button', onclick: () => act.send(crew, way) }, crew.length > 1 ? 'Send both' : `Send ${crew[0]!.name}`);
  const breedBtn = (a: Bird, b: Bird, primary: boolean) =>
    h('button', { class: `btn big ${primary ? 'primary' : ''}`, type: 'button', onclick: () => act.breed(a, b) }, primary ? 'Breed these two' : 'Breed');

  function update() {
    const [a, b] = chosen();
    cells.forEach((c, i) => {
      const bird = run.birds[i]!;
      const on = picked.includes(bird.id);
      c.setAttribute('aria-pressed', String(on));
      c.classList.toggle('on', on);
      c.classList.toggle('point', !on && pair.includes(bird));
    });
    scene.show(chosen());

    if (!a) {
      const can = run.birds.find((x) => alone && usefulFor(o, x));
      panel.replaceChildren(
        pair.length
          ? h('p', null, h('b', null, 'Two halves make a whole. '), `${pair.map((x) => x.name).join(' and ')} each carry half of ${TALENT_NAME[[...want].find((t) => pair.every((x) => halves(x.genes, t)))!]}. Tap them both.`)
          : h('p', null, can ? `${can.name} can do this one. Tap a bird to send it, or two to breed them.` : 'Tap two birds to see what they would hatch.'),
      );
      buttons.replaceChildren();
      return;
    }
    if (!b) {
      const go = wayFor(o, [a]);
      const part = !alone && usefulFor(o, a);
      const line = go ? `${go.way.how}` : part ? 'Has half the job covered. Tap the bird to go with it, or a mate.' : 'Not up to this one. Tap a mate to see what they would hatch.';
      panel.replaceChildren(h('h2', null, a.name), tokenRow(a.genes, want, { label: true }), h('p', null, line));
      buttons.replaceChildren(...(go ? [sendBtn(go.crew, go.way, true)] : []));
      return;
    }
    const rows = TALENTS.map((t) => ({ t, eggs: forecast(a.genes, b.genes, t) })).filter((r) => r.eggs[0]! > 0);
    rows.sort((x, y) => Number(want.has(y.t)) - Number(want.has(x.t)));
    const both = alone ? null : wayFor(o, [a, b]);
    panel.replaceChildren(
      h('h2', null, `${a.name} and ${b.name}`),
      h('p', { class: 'label' }, guide && pair.includes(a) && pair.includes(b) ? 'one egg in four gets both halves' : 'their four eggs will hold'),
      rows.length ? h('ul', { class: `casts ${rows.length > 6 ? 'many' : ''}` }, rows.map((r) => forecastRow(r.t, r.eggs, want.has(r.t)))) : h('p', null, 'No talents at all. Try another pair.'),
    );
    buttons.replaceChildren(...(both ? [breedBtn(a, b, false), sendBtn(both.crew, both.way, true)] : [breedBtn(a, b, true)]));
  }
  update();
  scene.start();

  return h(
    'main',
    { class: 'pen' },
    h(
      'section',
      { class: 'problem', 'aria-labelledby': 'obstacle' },
      h('div', { class: 'scene-box' }, scene.canvas),
      h('div', { class: 'problem-head' }, h('h1', { id: 'obstacle' }, o.name), h('span', { class: 'label' }, `${run.cleared.length + 1} of ${OBSTACLES.length}`)),
      waysLine(o),
      next ? h('p', { class: 'label next' }, `then ${next.name}: ${waysSaid(next)}`) : h('p', { class: 'label next' }, 'the last one'),
    ),
    h(
      'section',
      { class: 'flock', 'aria-label': 'Your flock' },
      h('div', { class: 'birds' }, cells, Array.from({ length: (cells.length > PEN_SIZE / 2 ? PEN_SIZE : PEN_SIZE / 2) - cells.length }, () => h('span', { class: 'bird empty', 'aria-hidden': 'true' }))),
      panel,
      buttons,
    ),
  );
}
