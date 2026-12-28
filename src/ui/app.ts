import { setSoundEnabled, sfx } from '../audio/sfx';
import { controlsHelp, openOuting } from '../farm/play';
import type { Bird } from '../game/birds';
import { TALENTS, TALENT_NAME, halves } from '../game/genes';
import { OBSTACLES, wanted, wayFor, type Way } from '../game/obstacles';
import { breed, clear, currentObstacle, isWon, keep, letGo, newRun, rescue, type Run } from '../game/run';
import { loadSave, storeSave, type Save } from '../game/save';
import { PAUSE_ICON, birdArt } from './art';
import { h } from './dom';
import { penScreen } from './pen';
import { pickScreen } from './pick';

const plural = (n: number) => `${n} ${n === 1 ? 'clutch' : 'clutches'}`;

/** Which screen is up follows from the run alone, so a refresh always lands where it left off. */
export class App {
  readonly save: Save = loadSave();
  private picked: string[] = [];

  constructor(private mount: HTMLElement) {
    setSoundEnabled(this.save.sound);
    this.render();
  }

  private commit() {
    storeSave(this.save);
    this.render();
  }

  /** The new bird goes in already tapped: it is the one you will want to use. */
  private take(run: Run, b: Bird | null) {
    keep(run, b?.id ?? null);
    this.picked = b && !run.guest ? [b.id] : [];
    this.commit();
  }

  render() {
    const run = this.save.run;
    if (!run || run.cleared.length === 0) return this.show(this.title(run), false);
    if (isWon(run)) return this.show(this.end(run), false);
    const o = currentObstacle(run)!;
    const want = wanted(o);
    if (rescue(run)) storeSave(this.save);

    if (run.guest) {
      const guest = run.guest;
      const all = [...run.birds, guest];
      return this.show(
        pickScreen({
          title: 'The pen is full',
          line: `${guest.name} needs a perch. Who leaves?`,
          birds: all,
          want,
          note: (b) => {
            const last = TALENTS.filter((t) => halves(b.genes, t) && all.every((x) => x === b || !halves(x.genes, t)));
            return last.length ? `last ${last.map((t) => TALENT_NAME[t]).join(', ')}` : null;
          },
          yes: (b) => `Let ${b.name} go`,
          onPick: (b) => {
            letGo(run, b!.id);
            this.picked = b === guest ? [] : [guest.id];
            this.commit();
          },
        }),
      );
    }
    if (run.nest)
      return this.show(pickScreen({ title: 'Four eggs', line: 'Keep one.', birds: run.nest, want, hatch: true, yes: (b) => `Keep ${b.name}`, no: 'Keep none', onPick: (b) => this.take(run, b) }));
    if (run.strays)
      return this.show(pickScreen({ title: 'Two strays at the gate', line: `Take one. Next up is ${o.name}.`, birds: run.strays, want, yes: (b) => `Take ${b.name}`, no: 'Take neither', onPick: (b) => this.take(run, b) }));

    const guide = this.save.best === null && run.clutches === 0;
    this.show(
      penScreen(run, this.picked, guide, {
        breed: (a, b) => {
          breed(run, a, b);
          this.picked = [];
          this.commit();
        },
        send: (crew, way) => this.goOut(run, crew, way),
      }),
    );
  }

  private goOut(run: Run, crew: Bird[], way: Way) {
    const o = currentObstacle(run)!;
    const first = this.save.best === null && run.cleared.length === 0;
    this.mount.replaceChildren();
    openOuting({
      obstacle: o,
      crew,
      way,
      stop: `${run.cleared.length + 1} of ${OBSTACLES.length}`,
      coach: first,
      onClear: (took) => {
        clear(run, o.id, took.method, crew);
        this.picked = [];
        if (isWon(run)) this.save.best = Math.min(this.save.best ?? Infinity, run.clutches);
        storeSave(this.save);
      },
      onClose: () => this.render(),
    });
  }

  private startRun(run: Run | null) {
    this.save.run = run ?? newRun(this.save.best === null);
    storeSave(this.save);
    const bird = this.save.run.birds[0]!;
    const { way, crew } = wayFor(OBSTACLES[0]!, [bird])!;
    this.goOut(this.save.run, crew, way);
  }

  /** The page, with the bar on top unless the page is its own thing. */
  private show(page: HTMLElement, bar = true) {
    const run = this.save.run;
    this.mount.replaceChildren(
      ...(bar && run
        ? [
            h(
              'header',
              { class: 'bar' },
              h('p', { class: 'wordmark' }, 'Fowl Play'),
              h('p', { class: 'score' }, h('span', { class: 'label' }, 'clutches '), h('b', null, String(run.clutches)), this.save.best !== null ? h('span', { class: 'label' }, ` best ${this.save.best}`) : null),
              h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Pause', onclick: () => this.openPause(), html: PAUSE_ICON }),
            ),
          ]
        : []),
      page,
    );
    window.scrollTo(0, 0);
  }

  private title(run: Run | null) {
    const flock = (run ?? newRun(true, 11)).birds;
    return h(
      'main',
      { class: 'title' },
      h('div', { class: 'title-art' }, flock.map((b) => birdArt(b))),
      h('h1', null, 'Fowl Play'),
      h('p', { class: 'lede' }, 'Twelve obstacles stand between the coop and the mill. Breed the chicken that gets past each one.'),
      h('button', { class: 'btn primary big', type: 'button', onclick: () => { sfx.select(); this.startRun(run); } }, 'Start'),
      h('p', { class: 'label' }, this.save.best !== null ? `your best: ${plural(this.save.best)}` : 'fewest clutches wins'),
    );
  }

  private end(run: Run) {
    const best = this.save.best === run.clutches;
    return h(
      'main',
      { class: 'end' },
      h('div', { class: 'end-head' }, h('p', { class: 'label' }, 'the mill is turning'), h('h1', null, plural(run.clutches)), h('p', null, best ? 'Your best yet. Can it be done in fewer?' : `Your best is ${this.save.best}.`)),
      h('button', { class: 'btn primary big', type: 'button', onclick: () => { this.save.run = null; this.picked = []; this.startRun(null); } }, 'New flock'),
      h(
        'ol',
        { class: 'record' },
        run.cleared.map((c, i) =>
          h('li', null, h('span', { class: 'no' }, String(i + 1)), h('span', { class: 'who' }, c.birds.map((b) => birdArt(b))), h('span', { class: 'what' }, h('b', null, OBSTACLES[i]!.name), h('span', null, `${c.birds.map((b) => b.name).join(' and ')} ${OBSTACLES[i]!.ways.find((w) => w.method === c.method)?.did ?? 'got past'}.`))),
        ),
      ),
    );
  }

  private openPause() {
    const sound = h('button', { class: 'btn', type: 'button', 'aria-pressed': String(this.save.sound) }, '');
    const label = () => { sound.textContent = `Sound is ${this.save.sound ? 'on' : 'off'}`; sound.setAttribute('aria-pressed', String(this.save.sound)); };
    label();
    sound.addEventListener('click', () => {
      this.save.sound = !this.save.sound;
      setSoundEnabled(this.save.sound);
      storeSave(this.save);
      label();
      sfx.tap();
    });
    const over = h('button', { class: 'btn quiet', type: 'button' }, 'Start over');
    let sure = false;
    over.addEventListener('click', () => {
      if (!sure) {
        sure = true;
        over.textContent = 'Tap again to let this flock go';
        return;
      }
      dialog.close();
      this.save.run = null;
      this.picked = [];
      this.commit();
    });
    const dialog = h(
      'dialog',
      { class: 'sheet', 'aria-label': 'Paused' },
      h('h2', null, 'How it works'),
      h(
        'ol',
        { class: 'rules' },
        h('li', null, 'Every talent is two halves. A bird with both can use it. A bird with one can only pass it on.'),
        h('li', null, 'A parent gives each egg one of its two halves. Four eggs show every way that can fall.'),
        h('li', null, 'Keep one egg from each clutch. Reach the mill in as few clutches as you can.'),
      ),
      h('p', { class: 'small muted' }, 'Tiny and Strong are the same gene, so no bird is ever both.'),
      h('p', { class: 'small muted' }, controlsHelp(true)),
      h('button', { class: 'btn primary big', type: 'button', onclick: () => dialog.close() }, 'Keep going'),
      h('div', { class: 'btn-row' }, sound, over),
    );
    dialog.addEventListener('close', () => dialog.remove());
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    document.body.appendChild(dialog);
    dialog.showModal();
    dialog.scrollTop = 0;
  }
}
