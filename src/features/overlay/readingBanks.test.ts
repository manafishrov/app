/* oxlint-disable no-magic-numbers, id-length -- saved/displayed layout fixtures */
import { expect, it } from 'vitest';

import { createDefaultOverlayLayout } from '@/stores/overlayDefaults';

import { readingBankConnections } from './readingBanks';

it('joins adjacent compatible readings without changing widgets or their hit areas', () => {
  const { widgets } = createDefaultOverlayLayout('Factory');
  const saved = JSON.stringify(widgets);
  const placements = new Map([
    ['thruster-rpm-1', { x: 200, y: 20, width: 80, height: 20 }],
    ['thruster-rpm-2', { x: 200, y: 44, width: 80, height: 20 }],
    ['thruster-rpm-3', { x: 200, y: 90, width: 80, height: 20 }],
  ]);
  expect([...readingBankConnections(widgets, placements)]).toEqual(['thruster-rpm-1']);
  expect(JSON.stringify(widgets)).toBe(saved);
  const second = widgets.find((widget) => widget.id === 'thruster-rpm-2');
  if (!second) {
    throw new Error('Missing fixture');
  }
  second.row += 1;
  expect(readingBankConnections(widgets, placements).size).toBe(0);
});
it('does not bridge mismatched widths or unrelated reading families', () => {
  const { widgets } = createDefaultOverlayLayout('Factory');
  const placements = new Map([
    ['target-depth', { x: 0, y: 0, width: 112, height: 46 }],
    ['depth', { x: 0, y: 50, width: 100, height: 24 }],
  ]);
  expect(readingBankConnections(widgets, placements).size).toBe(0);
  placements.set('depth', { x: 0, y: 50, width: 112, height: 24 });
  expect([...readingBankConnections(widgets, placements)]).toEqual(['target-depth']);
});

it('joins folded rows and columns only through an uninterrupted saved RPM run', () => {
  const { widgets } = createDefaultOverlayLayout('Folded bank');
  const placements = new Map([
    ['thruster-rpm-1', { x: 0, y: 0, width: 80, height: 20 }],
    ['thruster-rpm-2', { x: 84, y: 0, width: 80, height: 20 }],
    ['thruster-rpm-3', { x: 0, y: 24, width: 80, height: 20 }],
    ['thruster-rpm-4', { x: 84, y: 24, width: 80, height: 20 }],
  ]);
  expect([...readingBankConnections(widgets, placements)]).toEqual([
    'thruster-rpm-1',
    'thruster-rpm-2',
  ]);
  expect([...readingBankConnections(widgets, placements, 'right')]).toEqual([
    'thruster-rpm-1',
    'thruster-rpm-3',
  ]);
  const gap = widgets.find((widget) => widget.id === 'thruster-rpm-2');
  if (!gap) {
    throw new Error('Missing fixture');
  }
  gap.row += 1;
  expect(readingBankConnections(widgets, placements).has('thruster-rpm-1')).toBe(false);
  expect(readingBankConnections(widgets, placements, 'right').has('thruster-rpm-1')).toBe(false);
});
