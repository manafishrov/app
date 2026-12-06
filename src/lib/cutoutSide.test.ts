import { expect, it } from 'vitest';

import { cutoutSideFor } from './cutoutSide';

it('names the cutout side for each landscape rotation and none in portrait', () => {
  expect(cutoutSideFor('landscape-primary')).toBe('left');
  expect(cutoutSideFor('landscape-secondary')).toBe('right');
  expect(cutoutSideFor('portrait-primary')).toBeNull();
});
