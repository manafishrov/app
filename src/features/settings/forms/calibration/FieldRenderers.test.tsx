// @vitest-environment happy-dom
import { useAppForm } from '@manafishrov/ui/form';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it } from 'vitest';

import { NEGATIVE_ONE, ONE } from './constants';
import { AllocationField, DeadzoneField } from './FieldRenderers';
import { CALIBRATION_FORM_DEFAULT_VALUES, type FormValues } from './schema';

const STEP = 0.01;
const NEGATIVE_HALF = -0.5;
const NEGATIVE_FIFTH = -0.2;

const host = document.createElement('div');
let dispose = (): void => {
  host.replaceChildren();
};

const readDefaults = (): FormValues => CALIBRATION_FORM_DEFAULT_VALUES;
let readValues = readDefaults;

beforeEach(() => {
  document.body.append(host);
});

afterEach(() => {
  dispose();
  readValues = readDefaults;
  host.replaceChildren();
  host.remove();
});

const renderMatrixFields = (): HTMLInputElement[] => {
  dispose = render(() => {
    const form = useAppForm(() => ({
      defaultValues: {
        ...CALIBRATION_FORM_DEFAULT_VALUES,
        nullspaceVectors: CALIBRATION_FORM_DEFAULT_VALUES.thrusterAllocation.slice(0, 1),
      },
    }));
    readValues = (): FormValues => form.state.values;
    return (
      <>
        <AllocationField
          form={form}
          rowIndex={0}
          columnIndex={0}
          minimumValue={NEGATIVE_ONE}
          maximumValue={ONE}
          stepValue={STEP}
        />
        <DeadzoneField
          form={form}
          rowIndex={0}
          columnIndex={0}
          minimumValue={NEGATIVE_ONE}
          maximumValue={ONE}
          stepValue={STEP}
        />
      </>
    );
  }, host);
  return [...host.querySelectorAll('input')];
};

const settle = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

// Zag tracks focus through focusin/focusout, so dispatch them as a browser would.
const focusAndSelectAll = (input: HTMLInputElement): Promise<void> => {
  input.focus();
  input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  input.setSelectionRange(0, input.value.length);
  return settle();
};

const blur = (input: HTMLInputElement): Promise<void> => {
  input.blur();
  input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  return settle();
};

// Zag rejects characters in beforeinput; accepted ones replace the selection and fire input.
const typeCharacter = (input: HTMLInputElement, character: string): Promise<void> => {
  const { selectionStart, selectionEnd, value } = input;
  const accepted = input.dispatchEvent(
    new InputEvent('beforeinput', {
      data: character,
      inputType: 'insertText',
      bubbles: true,
      cancelable: true,
    }),
  );
  if (accepted) {
    input.value = `${value.slice(0, selectionStart ?? value.length)}${character}${value.slice(selectionEnd ?? value.length)}`;
    input.setSelectionRange(input.value.length, input.value.length);
    input.dispatchEvent(new InputEvent('input', { data: character, bubbles: true }));
  }
  return settle();
};

const typeCharacters = (input: HTMLInputElement, text: string): Promise<void> =>
  text === ''
    ? Promise.resolve()
    : typeCharacter(input, text.charAt(0)).then(() => typeCharacters(input, text.slice(1)));

const type = (input: HTMLInputElement, text: string): Promise<void> =>
  focusAndSelectAll(input)
    .then(() => typeCharacters(input, text))
    .then(() => blur(input));

const firstCell = (matrix: number[][]): number | undefined => matrix.flat()[0];

it('asks mobile keyboards for a minus key on signed matrix cells', () => {
  const cells = renderMatrixFields();
  expect(cells.map((cell) => cell.getAttribute('inputmode'))).toEqual(['text', 'text']);
});

it('accepts negative allocation and nullspace values and still clamps them', () => {
  const [allocation, nullspace] = renderMatrixFields();
  if (!allocation || !nullspace) {
    throw new Error('matrix inputs did not render');
  }
  return type(allocation, '-0.5')
    .then(() => type(nullspace, '-3'))
    .then(() => {
      expect(firstCell(readValues().thrusterAllocation)).toBe(NEGATIVE_HALF);
      expect(firstCell(readValues().nullspaceVectors)).toBe(NEGATIVE_ONE);
    });
});

it('rejects letters typed on the full keyboard', () => {
  const [allocation] = renderMatrixFields();
  if (!allocation) {
    throw new Error('allocation input did not render');
  }
  return type(allocation, 'a-b0.2').then(() => {
    expect(allocation.value).toBe('-0.2');
    expect(firstCell(readValues().thrusterAllocation)).toBe(NEGATIVE_FIFTH);
  });
});
