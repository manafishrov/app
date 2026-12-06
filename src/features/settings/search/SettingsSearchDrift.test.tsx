// @vitest-environment happy-dom
import type { Component } from 'solid-js';

import { LocaleProvider, ThemeProvider } from '@manafishrov/ui';
import { render } from 'solid-js/web';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { defaultConfig, setConfigStore } from '@/stores/config';

import type { SettingEntry } from './settingEntry';

import { CONTROLS_TABS, setControlsTab, type ControlsTab } from '../input/controlsTab';
import { getSettingsGroups } from '../settingsSections';
import { SETTING_ENTRIES } from './settingsIndex';
import { NO_REVEAL, resetRevealedState, REVEALS } from './settingsRevealFixture';

/*
 * Renders every settings page and checks it against the search index, so a
 * setting cannot be added, renamed or removed without search following.
 */

const { never } = vi.hoisted(() => ({
  never: (): Promise<never> =>
    new Promise<never>(() => {
      // Native calls and the network never answer here, so pages show their loading state.
    }),
}));

// Every page renders as on a desktop with a touch screen, so the touch tab exists too.
vi.mock('@/lib/platform', () => ({ isMobile: false, isAndroid: false, hasTouchScreen: true }));
vi.mock('@tauri-apps/api/core', (importOriginal) =>
  importOriginal<object>().then((original) => ({ ...original, invoke: vi.fn(never) })),
);
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn(never), emit: vi.fn(never) }));
vi.mock('@/tauri/detection', (importOriginal) =>
  importOriginal<object>().then((original) => ({
    ...original,
    listDetectionExecutionProviders: vi.fn(() => Promise.resolve(['auto', 'cpu'])),
  })),
);
vi.mock('idb', () => ({ openDB: vi.fn(never), deleteDB: vi.fn(never) }));
// Happy DOM rejects a cancelled animation's promise, which the spinner does on unmount.
vi.mock('@/components/ThrusterRpm', () => ({ ThrusterRpm: (): null => null }));

/**
 * Settings that exist but need a live ROV with installed scripts to render.
 * Keep this list short: anything else must render in this test.
 */
const NEEDS_LIVE_ROV = new Set(['customActions.installed']);

/** Labels and headings of things a person sets or looks for on a settings page. */
const LABEL_SELECTOR = [
  '[data-part="label"]:is([data-scope="field"], [data-scope="switch"], [data-scope="slider"], [data-scope="select"], [data-scope="radio-group"], [data-scope="number-input"], [data-scope="combobox"])',
  '[data-scope="fieldset"][data-part="legend"]',
  'label:not([data-scope])',
  'legend:not([data-scope])',
  '[data-slot="card-title"]',
  'h2',
  'h3',
  'h4',
].join(', ');
const HEADING_SELECTOR = 'h2, h3, h4, legend, [data-slot="card-title"]';
const SETTLE_MS = 50;
const PAD_ID = 'Test controller';

const PAGES = import.meta.glob<{ Route: { options: { component: Component } } }>(
  '../../../routes/settings/**/index.tsx',
);

const routePath = (file: string): string =>
  file.replace('../../../routes', '').replace(/\/index\.tsx$/, '') || '/settings';

const entryById = new Map(SETTING_ENTRIES.map((entry) => [entry.id, entry]));

/** A page, and the fallback whose hidden settings it shows, if any. */
type PageCase = { file: string; to: string; tab: ControlsTab | null; reveal: string | null };
const PAGE_CASES = Object.keys(PAGES).flatMap((file): PageCase[] => {
  const to = routePath(file);
  return to === '/settings/controls'
    ? CONTROLS_TABS.map((tab) => ({ file, to, tab, reveal: null }))
    : [{ file, to, tab: null, reveal: null }];
});
/** Each page again in the state that shows the settings hidden behind a fallback. */
const REVEAL_CASES = Object.keys(REVEALS).map((reveal): PageCase => {
  const fallback = entryById.get(reveal);
  const page = PAGE_CASES.find(
    (candidate) =>
      candidate.to === (fallback ? fallback.to : null) &&
      candidate.tab === ((fallback && fallback.tab) ?? null),
  );
  if (!page) {
    throw new Error(`No settings page shows ${reveal}`);
  }
  return { file: page.file, to: page.to, tab: page.tab, reveal };
});
const CASES = [...PAGE_CASES, ...REVEAL_CASES];

const squash = (value: string): string => value.replaceAll(/\s+/g, ' ').trim();
const text = (element: Element): string => squash(element.textContent ?? '');
/** What the anchor shows, including the names of controls labelled only for assistive tech. */
const shownText = (anchor: Element): string =>
  [
    ...[anchor, ...anchor.querySelectorAll('[aria-label]')].map(
      (element) => element.getAttribute('aria-label') ?? '',
    ),
    text(anchor),
  ].join(' ');
const anchorEntry = (anchor: HTMLElement | null): SettingEntry | null =>
  (anchor && entryById.get(anchor.dataset['settingId'] ?? '')) ?? null;

const host = document.createElement('div');
let dispose = (): void => {
  host.replaceChildren();
};

beforeAll(() => {
  // A connected, selected controller shows the controller bindings.
  Object.defineProperty(navigator, 'getGamepads', {
    configurable: true,
    value: () => [{ id: PAD_ID, index: 0, connected: true, axes: [], buttons: [] }],
  });
  vi.stubGlobal('fetch', vi.fn(never));
  vi.stubGlobal('indexedDB', {});
});

afterEach(() => {
  dispose();
  host.remove();
});

/** Lets resources and effects settle. */
const settle = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, SETTLE_MS);
  });

const renderPage = (page: PageCase): Promise<HTMLElement[]> => {
  setConfigStore({ ...structuredClone(defaultConfig), selectedGamepadId: PAD_ID });
  resetRevealedState();
  if (page.tab) {
    setControlsTab(page.tab);
  }
  const reveal = page.reveal === null ? NO_REVEAL : (REVEALS[page.reveal] ?? NO_REVEAL);
  reveal.before();
  const load = PAGES[page.file];
  if (!load) {
    throw new Error(`No route module for ${page.file}`);
  }
  return load()
    .then(({ Route }) => {
      document.body.append(host);
      dispose = render(
        () => (
          <ThemeProvider>
            <LocaleProvider locale='en-gb'>
              <Route.options.component />
            </LocaleProvider>
          </ThemeProvider>
        ),
        host,
      );
      return settle();
    })
    .then(() => {
      if (!reveal.after) {
        return;
      }
      reveal.after(host);
      return settle();
    })
    .then(() => [...host.querySelectorAll<HTMLElement>('[data-setting-id]')]);
};

/** A heading over a block of anchored settings, such as a bindings section, needs no entry. */
const headsAnchoredSettings = (element: Element): boolean =>
  element.matches(HEADING_SELECTOR) &&
  element.parentElement !== null &&
  element.parentElement.querySelector('[data-setting-id]') !== null;

const isIndexed = (element: Element): boolean => {
  const entry = anchorEntry(element.closest<HTMLElement>('[data-setting-id]'));
  return (entry !== null && entry.label() === text(element)) || headsAnchoredSettings(element);
};

/** Its fallback stands in for a hidden setting, except on a page set up to show it. */
const isRendered = (entry: SettingEntry, anchors: HTMLElement[], reveal: string | null): boolean =>
  anchors.some((anchor) => {
    const id = anchor.dataset['settingId'];
    return id === entry.id || (id === entry.fallback && entry.fallback !== reveal);
  });

describe.each(CASES)('settings page $to $tab showing $reveal', (page) => {
  it('gives every labelled setting a search entry with the label it shows', () =>
    renderPage(page).then(() => {
      const unindexed = [...host.querySelectorAll(LABEL_SELECTOR)]
        .filter((element) => text(element) !== '' && !isIndexed(element))
        .map((element) => text(element));
      expect(
        unindexed,
        'add these to the settings search index and wrap them in a SettingAnchor',
      ).toEqual([]);
    }));

  it('shows the label and description of each anchored entry', () =>
    renderPage(page).then((anchors) => {
      for (const anchor of anchors) {
        const entry = anchorEntry(anchor);
        expect(entry, anchor.dataset['settingId']).not.toBeNull();
        expect(entry === null ? '' : entry.to).toBe(page.to);
        expect(shownText(anchor)).toContain(entry === null ? '' : entry.label());
        if (entry !== null && entry.description) {
          expect(text(anchor), entry.id).toContain(squash(entry.description()));
        }
      }
    }));

  it('renders every search entry of the page', () =>
    renderPage(page).then((anchors) => {
      const missing = SETTING_ENTRIES.filter(
        (entry) =>
          entry.to === page.to &&
          (entry.tab ?? null) === page.tab &&
          entry.available !== false &&
          !NEEDS_LIVE_ROV.has(entry.id) &&
          !isRendered(entry, anchors, page.reveal),
      ).map((entry) => entry.id);
      expect(missing, 'these entries have no SettingAnchor on the page').toEqual([]);
    }));
});

describe('settings search index', () => {
  it('has unique ids, fallbacks on the same page, and pages in the sidebar', () => {
    const ids = SETTING_ENTRIES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    const pages = new Set(
      getSettingsGroups().flatMap((group) => group.items.map((item) => item.to)),
    );
    for (const entry of SETTING_ENTRIES) {
      expect(pages.has(entry.to), entry.id).toBe(true);
      if (typeof entry.fallback === 'string') {
        const fallback = SETTING_ENTRIES.find((other) => other.id === entry.fallback);
        expect(fallback ? fallback.to : null, entry.id).toBe(entry.to);
      }
    }
  });

  it('shows every setting with a fallback in a state where it renders', () => {
    const unrevealed = SETTING_ENTRIES.filter(
      (entry) =>
        typeof entry.fallback === 'string' &&
        !(entry.fallback in REVEALS) &&
        !NEEDS_LIVE_ROV.has(entry.id),
    ).map((entry) => entry.id);
    expect(unrevealed, 'add a REVEALS state that shows these settings').toEqual([]);
  });

  it('covers every settings page route', () => {
    const routes = new Set(PAGE_CASES.map((page) => page.to));
    const pages = getSettingsGroups().flatMap((group) => group.items.map((item) => item.to));
    expect(pages.filter((to) => !routes.has(to))).toEqual([]);
    // A settings route missing from the sidebar would be unreachable from search too.
    expect([...routes].filter((to) => !pages.includes(to))).toEqual([]);
  });
});
