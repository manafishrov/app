type CutoutSide = 'left' | 'right';

/** Which side the camera cutout is on. WebKit on iOS reports landscape-primary
 * with the top of the phone, and so the Dynamic Island, on the left. */
export const cutoutSideFor = (orientation: string): CutoutSide | null => {
  if (orientation === 'landscape-primary') {
    return 'left';
  }
  return orientation === 'landscape-secondary' ? 'right' : null;
};

/**
 * In landscape iOS reports the Dynamic Island's inset on both sides, although it
 * is only on one. Marks the side it is on, so the other side keeps clear of
 * the rounded corners only.
 */
export const trackCutoutSide = (): (() => void) => {
  const root = document.documentElement;
  const { orientation } = screen;
  const update = (): void => {
    const side = cutoutSideFor(orientation.type);
    if (side) {
      root.dataset['cutoutSide'] = side;
    } else {
      delete root.dataset['cutoutSide'];
    }
  };
  orientation.addEventListener('change', update);
  update();
  return (): void => {
    orientation.removeEventListener('change', update);
    delete root.dataset['cutoutSide'];
  };
};
