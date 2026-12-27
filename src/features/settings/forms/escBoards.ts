import type {
  EscBoard,
  EscChoice,
  EscChoices,
  EscImage,
  EscScan,
  EscSelection,
} from '@/stores/escScan';

// Most ROVs have 4-in-1 boards. An ESC cannot say which others share its board, so single
// ESCs are grouped too, until the operator separates them.
const ESCS_PER_GROUP = 4;
const MIN_RANGE_LENGTH = 3;

/** ESCs of one group that are the same, and so get the same firmware. */
export type EscRow = {
  key: string;
  escs: number[];
  state: EscBoard['state'];
  /** What the ESCs call themselves, even if there is no firmware by that name. */
  reported: string | null;
  /** The firmware to flash: the operator's choice, or else that of the detected board. */
  image: EscImage | null;
  /** The operator named the board, now or at an earlier flash. */
  chosenByHand: boolean;
  /** The ROV cannot check the image, because no ESC reported this board. */
  unverified: boolean;
  selected: boolean;
  /** What the operator can choose from. Empty for a board that named itself. */
  options: EscImage[];
};

const findImage = (scan: EscScan, id?: string | null): EscImage | null =>
  scan.images.find((image) => image.id === id) ?? null;

const groupOf = (esc: EscBoard): number => Math.ceil(esc.esc / ESCS_PER_GROUP);

/** Images that fit the chip. What the rest of the group uses comes first, then tested ones. */
const optionsFor = (scan: EscScan, esc: EscBoard): EscImage[] => {
  if (esc.layout === null || (esc.image !== null && !esc.chosenByHand)) {
    return [];
  }
  const neighbours = new Set(
    scan.escs.filter((other) => groupOf(other) === groupOf(esc)).map((other) => other.image),
  );
  const fitting = scan.images.filter((image) => image.layout === esc.layout);
  const first = fitting.filter((image) => neighbours.has(image.id));
  const others = fitting.filter((image) => !neighbours.has(image.id));
  return [
    ...first,
    ...others.filter((image) => image.tested),
    ...others.filter((image) => !image.tested),
  ];
};

const toRow = (scan: EscScan, esc: EscBoard, choice: EscChoice): Omit<EscRow, 'key'> => {
  const image = findImage(scan, choice.image) ?? findImage(scan, esc.image);
  const unverified = image !== null && image.id !== esc.image;
  return {
    escs: [],
    state: esc.state,
    reported: esc.board,
    image,
    chosenByHand: unverified || esc.chosenByHand,
    unverified,
    // Tested boards are selected from the start, others only once the operator says so.
    selected: image !== null && (choice.selected ?? image.tested),
    options: optionsFor(scan, esc),
  };
};

/** One row for each group of four, more if its ESCs differ, or one for each ESC. */
export const escRows = (scan: EscScan, choices: EscChoices): EscRow[] => {
  const rows = new Map<string, EscRow>();
  for (const esc of scan.escs) {
    const { state, layout, image, board, chosenByHand } = esc;
    const shared = [groupOf(esc), state, layout, image, board, chosenByHand].join('|');
    const together = choices[shared] ?? {};
    const key = together.separate === true ? `${shared}|${esc.esc}` : shared;
    const row = rows.get(key) ?? { key, ...toRow(scan, esc, { ...together, ...choices[key] }) };
    row.escs.push(esc.esc);
    rows.set(key, row);
  }
  return [...rows.values()];
};

/** Whether the ESCs of a row can be flashed, but only all the same for now. */
export const canSeparate = (row: EscRow): boolean =>
  row.escs.length > 1 && (row.image !== null || row.options.length > 0);

export const toSelection = (scan: EscScan, choices: EscChoices): EscSelection => {
  const images: EscSelection['images'] = scan.escs.map(() => null);
  const chosenByHand: number[] = [];
  for (const row of escRows(scan, choices)) {
    if (row.selected && row.image) {
      for (const esc of row.escs) {
        images[esc - 1] = row.image.id;
      }
      if (row.unverified) {
        chosenByHand.push(...row.escs);
      }
    }
  }
  return { images, reported: scan.escs.map((esc) => esc.board), chosenByHand };
};

/** "1–4", or "1, 2, 4" when some are missing. */
export const formatEscs = (escs: readonly number[]): string => {
  const [first = 0] = escs;
  const last = first + escs.length - 1;
  const consecutive = escs.every((esc, index) => esc === first + index);
  return consecutive && escs.length >= MIN_RANGE_LENGTH ? `${first}–${last}` : escs.join(', ');
};

export const imageLabel = (image: EscImage): string => image.name ?? image.board;
