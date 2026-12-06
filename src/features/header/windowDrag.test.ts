// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';

import { startsWindowDrag } from './windowDrag';

afterEach(() => {
  document.body.replaceChildren();
});

const mountHeader = (): HTMLElement => {
  const header = document.createElement('header');
  document.body.append(header);
  return header;
};

it('drags the window from the empty header surface', () => {
  const header = mountHeader();
  const title = document.createElement('span');
  header.append(title);
  expect(startsWindowDrag(header, title)).toBe(true);
});

it('leaves buttons and links in the header to their own clicks', () => {
  const header = mountHeader();
  const button = document.createElement('button');
  const icon = document.createElement('span');
  button.append(icon);
  header.append(button);
  expect(startsWindowDrag(header, icon)).toBe(false);
});

it('ignores presses inside a popover portaled out of the header', () => {
  const header = mountHeader();
  const popover = document.createElement('div');
  const radioLabel = document.createElement('label');
  popover.append(radioLabel);
  document.body.append(popover);
  expect(startsWindowDrag(header, radioLabel)).toBe(false);
});
