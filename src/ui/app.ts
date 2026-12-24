import { h } from './dom';
import type { Store } from '../state/store';
import type { Ctx, Tab, UiState } from './ctx';
import { renderCoop } from './screens/coop';
import { renderBreed } from './screens/breed';
import { renderHatchery } from './screens/hatchery';
import { renderFowldex } from './screens/almanac';
import { renderFarm, openOutingPicker } from './screens/farm';
import { renderJobs } from './screens/jobs';
import { renderShow } from './screens/show';
import { currentMission } from '../state/farm';
import { setPin } from '../state/jobs';
import { MISSION_BY_ID } from '../farm/missions';
import { showChickenDetail } from './chickenDetail';
import { openHatchOverlay } from './hatch';
import { renderWelcome } from './welcome';
import { openSettings } from './settings';
import { closeAllModals, toast } from './components';
import { markCorn } from './marks';
import { TRAIT_BY_ID } from '../data/traits';
import { BREED_BY_ID } from '../data/breeds';
import { MILESTONE_BY_ID } from '../data/milestones';
import { ABILITY_BY_ID } from '../genetics/abilities';
import { sfx, setSoundEnabled } from '../audio/sfx';
import { applyTheme } from './theme';
import type { DiscoveryReport } from '../state/game';
import type { Chicken } from '../chickens/chicken';
import { openOuting, type OutingPlan } from '../farm/play';

const TABS: { id: Tab; label: string }[] = [
  { id: 'farm', label: 'Course' },
  { id: 'breed', label: 'Breed' },
  { id: 'coop', label: 'Flock' },
];
/** Pages without a tab of their own, and the tab they belong to. */
const UNDER: Partial<Record<Tab, Tab>> = { jobs: 'farm', hatchery: 'breed', fowldex: 'coop', show: 'coop' };
const isPage = (id: string): id is Tab => TABS.some((t) => t.id === id) || id in UNDER;

const ICON = (paths: string) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
// Hand-drawn tab icons: a flag on the course, an egg and the coop.
const TAB_ICONS: Partial<Record<Tab, string>> = {
  farm: ICON('<path d="M6.5 21V3.5"/><path d="M6.5 4.5c3-1.6 5.4 1.4 11 0-1.4 2.4-1.4 4.8 0 7.4-5.6 1.4-8-1.6-11 0"/><path d="M3 21h15"/>'),
  coop: ICON('<path d="M3 11l9-7 9 7"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-4a2 2 0 0 1 4 0v4"/><path d="M8 20v2M16 20v2"/>'),
  breed: ICON('<path d="M12 3c3.6 0 6.5 5.2 6.5 10a6.5 6.5 0 0 1-13 0C5.5 8.2 8.4 3 12 3z"/>'),
};
const SETTINGS_ICON = ICON('<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.2" fill="var(--card)"/><circle cx="15" cy="17" r="2.2" fill="var(--card)"/>');


export class App implements Ctx {
  ui: UiState = { tab: 'farm', parentA: null, parentB: null, coopSort: 'newest', showMeadow: false, almanacTab: 'flock', waysOpen: false, stop: null, highlightId: null };
  private root: HTMLElement;
  private main: HTMLElement;
  private cornEl: HTMLElement;
  private navEl: HTMLElement;
  private lastCorn: number;
  private scrollMemory: Partial<Record<Tab, number>> = {};

  constructor(public store: Store, mount: HTMLElement) {
    this.root = mount;
    this.lastCorn = store.state.corn;
    setSoundEnabled(store.state.settings.sound);
    applyTheme(store.state.theme);
    const hash = location.hash.replace('#', '');
    if (isPage(hash)) this.ui.tab = hash;
    this.cornEl = h('div', { class: 'corn-pill', title: 'Corn' }, markCorn(), h('span', null, String(store.state.corn)));
    this.main = h('main', { class: 'screen' });
    this.navEl = h('nav', { class: 'nav', 'aria-label': 'Main' });
    this.root.replaceChildren(
      h('header', { class: 'header' }, h('div', { class: 'brand' }, h('p', { class: 'wordmark' }, 'Fowl Play'), h('small', null, 'breed it · become it')), h('div', { class: 'header-right' }, this.cornEl, h('button', { class: 'icon-btn', 'aria-label': 'Settings', onclick: () => this.openSettings(), html: SETTINGS_ICON }))),
      this.main,
      this.navEl,
    );
    store.subscribe(() => this.rerender());
    window.addEventListener('hashchange', () => {
      const t = location.hash.replace('#', '');
      if (isPage(t) && t !== this.ui.tab) { this.ui.tab = t; this.rerender(); }
    });
    if (store.loadNote) setTimeout(() => toast(store.loadNote!), 400);
    this.rerender();
    if (store.state.onboarding === 'pickSecond' || store.state.onboarding === 'welcome') {
      const welcome = renderWelcome(this);
      if (welcome.childElementCount > 0) {
        // The app underneath is out of reach until the welcome is done.
        document.getElementById('app')?.setAttribute('inert', '');
        document.body.appendChild(welcome);
      }
    }
  }

  get state() {
    return this.store.state;
  }

  navigate(tab: Tab) {
    this.scrollMemory[this.ui.tab] = window.scrollY;
    this.ui.tab = tab;
    this.ui.waysOpen = false;
    closeAllModals();
    history.replaceState(null, '', `#${tab}`);
    this.rerender();
    window.scrollTo({ top: tab === 'coop' && this.ui.highlightId ? window.scrollY : 0 });
  }

  rerender() {
    const s = this.state;
    const y = window.scrollY;
    let screen: HTMLElement;
    try {
      switch (this.ui.tab) {
        case 'breed': screen = renderBreed(this); break;
        case 'hatchery': screen = renderHatchery(this); break;
        case 'fowldex': screen = renderFowldex(this); break;
        case 'jobs': screen = renderJobs(this); break;
        case 'show': screen = renderShow(this); break;
        case 'coop': screen = renderCoop(this); break;
        default: screen = renderFarm(this);
      }
    } catch (err) {
      console.error(err);
      screen = h('div', { class: 'empty' }, 'Something went wrong drawing this screen. ', h('button', { class: 'btn sm', onclick: () => this.navigate('coop') }, 'To the flock'));
    }
    this.main.replaceChildren(screen);
    requestAnimationFrame(() => window.scrollTo({ top: y }));
    const here = UNDER[this.ui.tab] ?? this.ui.tab;
    this.navEl.replaceChildren(
      ...TABS.map((t) =>
        h('button', { class: t.id === here ? 'active' : '', 'aria-current': t.id === here ? 'page' : undefined, onclick: () => { sfx.tap(); this.navigate(t.id); } }, h('span', { class: 'ico', 'aria-hidden': 'true', html: TAB_ICONS[t.id] }), t.label, t.id === 'breed' && s.eggs.length ? h('span', { class: 'badge', 'aria-label': `${s.eggs.length} to hatch` }, String(s.eggs.length)) : null),
      ),
    );
    const cornSpan = this.cornEl.lastElementChild as HTMLElement;
    cornSpan.textContent = String(s.corn);
    if (s.corn !== this.lastCorn) {
      this.cornEl.classList.remove('bump');
      void this.cornEl.offsetWidth;
      this.cornEl.classList.add('bump');
      this.lastCorn = s.corn;
    }
  }

  showChicken(id: string) {
    showChickenDetail(this, id);
  }

  openHatch(eggId: string) {
    openHatchOverlay(this, eggId);
  }

  breedWith(chickenId: string) {
    this.ui.parentA = chickenId;
    this.ui.parentB = null;
    this.navigate('breed');
  }

  aimAt(missionId: string, combo?: string[]) {
    const def = MISSION_BY_ID[missionId];
    if (!def) return;
    this.ui.parentA = this.ui.parentB = null;
    this.store.commit((s) => setPin(s, { kind: 'mission', id: def.id, name: def.name, needs: combo ? [combo] : undefined }));
    this.navigate('breed');
  }

  playAs(chickenIds: string | string[], plan?: OutingPlan) {
    closeAllModals();
    const next = currentMission(this.state);
    const to = plan ?? (next ? ({ kind: 'explore', to: next.id } as const) : null);
    if (!to) return this.navigate('farm');
    openOuting(this, Array.isArray(chickenIds) ? chickenIds : [chickenIds], to);
  }

  chooseOuting(plan?: OutingPlan) {
    openOutingPicker(this, plan);
  }

  openSettings() {
    openSettings(this);
  }

  toastCorn(amount: number) {
    if (amount > 0) toast(`+${amount} corn`);
  }

  announce(report: DiscoveryReport, chicken?: Chicken | null) {
    const who = chicken?.name ?? 'A chicken';
    // Everything one event discovered goes into a single toast, so they never stack.
    const lines: string[] = [];
    let tone: 'default' | 'gold' | 'purple' = 'default';
    const bump = (t: 'gold' | 'purple') => { if (tone !== 'gold') tone = t; };
    for (const b of report.newBreeds) {
      lines.push(`${BREED_BY_ID[b.id]?.name ?? 'Breed'} added to the Fowldex${b.how === 'resemblance' ? ` (${who} looks the part)` : ''}`);
      bump('gold');
    }
    if (report.milestones.length > 0) {
      lines.push(`Milestone: ${report.milestones.map((m) => MILESTONE_BY_ID[m]?.name ?? m).join(' · ')}`);
      bump('gold');
    }
    if (report.newAbilities.length > 0) {
      lines.push(`New ability in the flock: ${report.newAbilities.map((a) => ABILITY_BY_ID[a]?.name ?? a).join(', ')}`);
      bump('purple');
    }
    const traitDefs = report.newTraits.map((t) => TRAIT_BY_ID[t]).filter((d): d is NonNullable<typeof d> => !!d);
    if (traitDefs.length > 0) {
      const rank = { common: 0, uncommon: 1, rare: 2, exotic: 3, legendary: 4 };
      const top = [...traitDefs].sort((a, b) => rank[b.rarity] - rank[a.rarity]).slice(0, 3);
      const rest = traitDefs.length - top.length;
      lines.push(`New trait${traitDefs.length > 1 ? 's' : ''}: ${top.map((d) => d.name).join(', ')}${rest > 0 ? ` and ${rest} more` : ''}`);
      if (top.some((d) => d.rarity === 'legendary')) bump('gold');
      else if (top.some((d) => d.rarity === 'rare' || d.rarity === 'exotic')) bump('purple');
    }
    if (report.corn > 0) lines.push(`+${report.corn} corn`);
    if (lines.length === 0) return;
    if (lines.length > (report.corn > 0 ? 1 : 0)) sfx.discovery();
    toast(lines.length === 1 ? lines[0] : h('div', { class: 'toast-lines' }, lines.map((l) => h('div', null, l))), tone);
  }
}
