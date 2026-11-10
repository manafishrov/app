import type { Rect } from '@/features/cockpit/geometry';
import type { OverlayWidget } from '@/stores/overlayTypes';

const family = (type: string): string => {
  if (type.startsWith('thrusterRpm')) {
    return 'rpm';
  }
  if (type === 'currentDepth' || type === 'desiredDepth') {
    return 'depth';
  }
  if (type === 'waterTemperature' || type === 'electronicsTemperature') {
    return 'temperature';
  }
  if (type === 'currentDraw' || type === 'batteryLevel') {
    return 'power';
  }
  return '';
};
const [undef] = [] as undefined[];
const GUTTER = 4;
const TOLERANCE = 0.5;
/** Only readings reachable through contiguous saved rows belong to this bank. */
const followingReadings = (
  widget: OverlayWidget,
  widgets: readonly OverlayWidget[],
): OverlayWidget[] => {
  const result: OverlayWidget[] = [];
  const nextReading = (row: number): OverlayWidget | undefined =>
    widgets.find(
      (candidate) =>
        candidate.column === widget.column &&
        candidate.row === row &&
        family(candidate.type) === family(widget.type),
    );
  let next = nextReading(widget.row + widget.rowSpan);
  while (next) {
    result.push(next);
    next = nextReading(next.row + next.rowSpan);
  }
  return result;
};
const meets = (rect: Rect, other: Rect, direction: 'below' | 'right'): boolean =>
  direction === 'below'
    ? Math.abs(rect.x - other.x) < TOLERANCE &&
      Math.abs(rect.width - other.width) < TOLERANCE &&
      Math.abs(other.y - rect.y - rect.height - GUTTER) < TOLERANCE
    : Math.abs(rect.y - other.y) < TOLERANCE &&
      Math.abs(rect.height - other.height) < TOLERANCE &&
      Math.abs(other.x - rect.x - rect.width - GUTTER) < TOLERANCE;
/** Join saved runs only where their rendered edges meet, including folded RPM rows. */
export const readingBankConnections = (
  widgets: readonly OverlayWidget[],
  placements: ReadonlyMap<string, Rect>,
  direction: 'below' | 'right' = 'below',
): Set<string> =>
  new Set(
    widgets
      .filter((widget) => {
        const rect = placements.get(widget.id);
        return (
          family(widget.type) !== '' &&
          rect !== undef &&
          followingReadings(widget, widgets).some((next) => {
            const other = placements.get(next.id);
            return other !== undef && meets(rect, other, direction);
          })
        );
      })
      .map((widget) => widget.id),
  );
