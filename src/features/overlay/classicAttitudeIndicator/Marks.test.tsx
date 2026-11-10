// @vitest-environment happy-dom
/* oxlint-disable no-magic-numbers, max-statements -- Keep measured threshold poses and their reactive assertions together. */
import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { expect, it } from 'vitest';

import { PitchLadder } from './Marks';

const transitions = [
  { degree: 40, pitch: -0.5 },
  { degree: -20, pitch: 16.93 },
  { degree: -40, pitch: -3.07 },
  { degree: 20, pitch: -20.5 },
];

it.each(
  [112, 164, 236, 284].flatMap((size) =>
    transitions.map(({ degree, pitch }) => ({ size, degree, pitch })),
  ),
)(
  'keeps the $degree° rung continuous through pitch $pitch° at size $size',
  ({ size, degree, pitch }) => {
    const host = document.createElement('div');
    const [currentPitch, setPitch] = createSignal(pitch - 0.1);
    const dispose = render(
      () => (
        <svg>
          <PitchLadder size={size} center={size / 2} pitch={currentPitch()} roll={0} />
        </svg>
      ),
      host,
    );
    try {
      const positionY = size / 2 - (degree * size) / 120;
      const line = [...host.querySelectorAll('g[data-attitude-detail] > line')].find(
        (element) => Math.abs(Number(element.getAttribute('y1')) - positionY) < 0.001,
      );
      if (!line || !line.parentElement) {
        throw new Error('Pitch rung missing');
      }
      const group = line.parentElement;
      const width = (): number => Number(line.getAttribute('x2')) - Number(line.getAttribute('x1'));
      const labels = (): number => group.querySelectorAll('text').length;
      const before = { width: width(), labels: labels() };
      setPitch(pitch + 0.1);
      expect(labels()).not.toBe(before.labels);
      expect(Math.abs(width() - before.width)).toBeLessThan(size * 0.02);
      setPitch(pitch - 0.1);
      expect(width()).toBeCloseTo(before.width);
      expect(labels()).toBe(before.labels);
    } finally {
      dispose();
    }
  },
);
