/** Whole amps; the unit is drawn separately like every other reading. */
export const formatCurrentDraw = (value: number | null): string =>
  value === null ? '—' : value.toFixed(0);
