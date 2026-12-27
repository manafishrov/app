import { batch, createSignal } from 'solid-js';

/** One ESC and the firmware image that belongs on it, as the ROV reports it. */
export type EscBoard = {
  esc: number;
  state: 'absent' | 'detected' | 'notDetected' | 'unsupported';
  engine: 'am32' | 'bluejay' | null;
  board: string | null;
  layout: string | null;
  image: string | null;
  chosenByHand: boolean;
  interrupted: boolean;
};

export type EscImage = {
  id: string;
  board: string;
  name: string | null;
  tested: boolean;
  layout: string;
};

export type EscScan = {
  version: string;
  escs: EscBoard[];
  images: EscImage[];
};

/** The image for each ESC, or `null` to leave it alone. */
export type EscSelection = {
  images: (string | null)[];
  /** What each ESC called itself when the operator decided. */
  reported: (string | null)[];
  chosenByHand: number[];
};

/** What the operator changed about a row of ESCs. */
export type EscChoice = { selected?: boolean; image?: string; separate?: boolean };
export type EscChoices = Partial<Record<string, EscChoice>>;

const [escScan, setEscScanInternal] = createSignal<EscScan | null>(null);
const [escChoices, setEscChoices] = createSignal<EscChoices>({});

/** Keeps the latest answer of this connection, or nothing once it is out of date. The ROV
 *  checks the boards again before it flashes, because they can be replaced at any time. */
const setEscScan = (scan: EscScan | null): void => {
  batch(() => {
    setEscScanInternal(scan);
    setEscChoices({});
  });
};

const setEscChoice = (row: string, choice: EscChoice): void => {
  setEscChoices((previous) => ({ ...previous, [row]: { ...previous[row], ...choice } }));
};

export { escChoices, escScan, setEscChoice, setEscScan };
